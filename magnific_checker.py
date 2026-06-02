#!/usr/bin/env python3
"""
Magnific (Freepik) cookie checker — standalone version.

Usage:
    python3 magnific_checker.py cookies.txt
    python3 magnific_checker.py path/to/folder/   # batch check all .txt in a folder

Requires:
    pip install curl_cffi
"""
import sys
import os
import json
from datetime import datetime, timezone
from curl_cffi import requests

# ---------- Status classification ----------
REJECTED_PURCHASE_STATUSES = {
    'unpaid', 'payment_failed', 'payment failed', 'failed', 'past_due',
    'cancelled', 'canceled', 'suspended', 'inactive',
    'on_hold', 'on hold', 'hold',
    'expired', 'ended', 'trial_expired', 'pending_payment', 'pending payment',
}

# Wind-down statuses: still VALID if next billing is in the future
WINDDOWN_STATUSES = {'non_renewed', 'non-renewed', 'non_renewing', 'non-renewing', 'paused'}


def is_rejected_status(status):
    if not status:
        return False
    return str(status).strip().lower().replace('-', '_') in {s.replace('-', '_') for s in REJECTED_PURCHASE_STATUSES}


# ---------- Cookie parser (Netscape format) ----------
def parse_cookie_content(text):
    cookies = {}
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        # Try Netscape tab-separated format
        parts = line.split('\t')
        if len(parts) >= 7:
            name, value = parts[5], parts[6]
            cookies[name] = value
            continue
        # Fallback: name=value;name=value
        for chunk in line.split(';'):
            if '=' in chunk:
                name, _, value = chunk.strip().partition('=')
                if name and value:
                    cookies[name.strip()] = value.strip()
    return cookies


# ---------- HTTP helper (Akamai-resistant) ----------
def magnific_get(url, cookies=None, headers=None, timeout=20):
    return requests.get(
        url,
        cookies=cookies,
        headers=headers,
        timeout=timeout,
        impersonate='chrome120',
        allow_redirects=True,
    )


# ---------- Main validator ----------
def validate_cookie(cookie_content):
    result = {
        'valid': False,
        'is_premium': False,
        'email': None,
        'plan': None,
        'status': None,
        'next_billing': None,
        'next_billing_in_future': False,
        'credits': 0,
        'country': None,
        'error': None,
    }

    cookies = parse_cookie_content(cookie_content)
    if 'GR_TOKEN' not in cookies and 'GR_REFRESH' not in cookies:
        result['error'] = 'Missing GR_TOKEN and GR_REFRESH'
        return result

    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
                      '(KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
        'Accept': 'application/json, text/plain, */*',
        'Referer': 'https://www.magnific.com/user/my-subscriptions',
    }

    # /api/user/session — best-effort (Akamai may challenge)
    is_premium = False
    wallet_id = ''
    try:
        sresp = magnific_get('https://www.magnific.com/api/user/session', cookies=cookies, headers=headers)
        if sresp.status_code == 200 and not sresp.text.lstrip().startswith('<'):
            sdata = sresp.json().get('data', sresp.json())
            is_premium = bool(sdata.get('premium'))
            wallet_id = sdata.get('wallet_id', '')
            result['email'] = sdata.get('email') or result['email']
    except Exception:
        pass

    # /user/api/my-subscriptions — source of truth (auto-refreshes GR_TOKEN)
    try:
        subresp = magnific_get('https://www.magnific.com/user/api/my-subscriptions', cookies=cookies, headers=headers)
        if subresp.status_code in (401, 403):
            result['error'] = f'Cookie expired or revoked ({subresp.status_code})'
            return result
        if subresp.status_code != 200:
            result['error'] = f'Subscription endpoint HTTP {subresp.status_code}'
            return result

        sub_data = subresp.json()

        # Billing → email / name / country
        billing = sub_data.get('billing', {}) or {}
        result['email'] = billing.get('customerBillingEmail') or result['email']
        result['country'] = billing.get('customerCountryCode')

        # Top-level permissions
        permissions = sub_data.get('permissions', {}) or {}
        if not permissions.get('isFree', True):
            is_premium = True
        if permissions.get('isFree') is True:
            is_premium = False

        # Active purchase
        purchases = sub_data.get('purchases', []) or []
        if purchases:
            p = purchases[0]
            result['status'] = p.get('purchaseStatus')
            result['plan'] = (p.get('purchaseProduct') or {}).get('productName')

            # Parse next billing date
            next_billing = p.get('purchaseNextBillingDate', '')
            if next_billing:
                result['next_billing'] = next_billing.split(' ')[0].split('T')[0]
                try:
                    nb = next_billing.replace('T', ' ').split('+')[0].split('.')[0].strip()
                    nb_dt = datetime.strptime(nb[:19], '%Y-%m-%d %H:%M:%S').replace(tzinfo=timezone.utc)
                    result['next_billing_in_future'] = nb_dt > datetime.now(timezone.utc)
                except Exception:
                    pass

            status_lc = (result['status'] or '').lower().replace('-', '_')
            plan_lc = (result['plan'] or '').lower()
            is_free_plan = 'free' in plan_lc

            if status_lc == 'active' and result['plan'] and not is_free_plan:
                is_premium = True
            elif status_lc in WINDDOWN_STATUSES and not is_free_plan and result['next_billing_in_future']:
                is_premium = True

    except Exception as e:
        result['error'] = f'Subscription fetch failed: {e}'
        return result

    # Wallet (credits)
    if wallet_id:
        try:
            wresp = magnific_get(
                f'https://www.magnific.com/user/api/my-subscriptions/wallet-info/{wallet_id}',
                cookies=cookies, headers=headers
            )
            if wresp.status_code == 200:
                wdata = wresp.json()
                result['credits'] = wdata.get('totalCreditsAvailable', 0)
        except Exception:
            pass

    # Final classification
    result['is_premium'] = is_premium
    if not is_premium:
        result['error'] = 'Account is not premium (Free)'
        return result

    if is_rejected_status(result['status']):
        result['error'] = f"Account inactive ({result['status']})"
        return result

    status_lc = (result['status'] or '').lower().replace('-', '_')
    if status_lc in WINDDOWN_STATUSES and not result['next_billing_in_future']:
        result['error'] = f"Subscription ended ({result['status']}, expired {result.get('next_billing')})"
        return result

    result['valid'] = True
    return result


# ---------- CLI ----------
def check_file(path):
    with open(path, 'r', encoding='utf-8', errors='ignore') as f:
        content = f.read()
    r = validate_cookie(content)
    icon = '✅' if r['valid'] else '❌'
    print(f"\n{icon} {os.path.basename(path)}")
    print(f"   Email: {r['email']}   Plan: {r['plan']}   Status: {r['status']}")
    print(f"   Credits: {r['credits']:,}   Next billing: {r['next_billing']}   Country: {r['country']}")
    if not r['valid']:
        print(f"   ⚠ Reason: {r['error']}")
    return r


def main():
    if len(sys.argv) < 2:
        print("Usage: python3 magnific_checker.py <cookies.txt | folder>")
        sys.exit(1)

    target = sys.argv[1]
    if os.path.isdir(target):
        files = sorted([os.path.join(target, f) for f in os.listdir(target) if f.endswith('.txt')])
        valid = sum(1 for f in files if check_file(f)['valid'])
        print(f"\n──── {valid}/{len(files)} valid ────")
    else:
        check_file(target)


if __name__ == '__main__':
    main()
