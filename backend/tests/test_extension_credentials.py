"""
Tests for extension-critical cookie delivery contract.

Focus:
1. GET /api/store/user/{user_id}/purchases -> each cookie purchase has has_credentials:true
2. GET /api/store/user/{user_id}/purchases/{purchase_id} -> cookie_content at TOP LEVEL,
   plain-text Netscape TSV (contains tabs+newlines), NOT base64.
3. End-to-end Freepik purchase from db.stock insertion -> checkout -> retrieval.
4. Extension ZIP download endpoint returns application/zip with manifest declaring
   cookies + magnific/freepik host permissions.
"""
import os
import io
import base64
import zipfile
import json
import asyncio
import pytest
import requests
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv("/app/backend/.env")
load_dotenv("/app/frontend/.env")

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]

TEST_EMAIL = "test@aibazaar.com"
TEST_PASSWORD = "Test@1234"
TEST_USER_ID = "7ce5d35a160609d8126032b8"

NETSCAPE_COOKIE = (
    "# Netscape HTTP Cookie File\n"
    ".magnific.com\tTRUE\t/\tTRUE\t1800000000\tGR_TOKEN\ttestvalue123\n"
    ".magnific.com\tTRUE\t/\tTRUE\t1800000000\tsession\tabc123\n"
)


@pytest.fixture(scope="module")
def api():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def mongo():
    client = MongoClient(MONGO_URL)
    db = client[DB_NAME]
    yield db
    client.close()


@pytest.fixture(scope="module")
def inserted_stock(mongo):
    """Insert a legacy Freepik stock item (db.stock) with base64 file_content
    matching how the bot writes accounts."""
    db = mongo
    import secrets
    stock_id = "TEST_STOCK_" + secrets.token_hex(6)
    file_content_b64 = base64.b64encode(NETSCAPE_COOKIE.encode("utf-8")).decode("utf-8")
    doc = {
        "id": stock_id,
        "email": f"TEST_freepik_{stock_id[:8]}@example.com",
        "plan": "Premium",
        "credits": 500000,
        "sold": False,
        "file_content": file_content_b64,
        "cookie": NETSCAPE_COOKIE,
        "warranty_days": 30,
        "price": 100,
        "source": "test_agent",
    }
    db.stock.insert_one(doc)

    # Also make sure settings skip validation so external magnific call is bypassed.
    db.settings.update_one(
        {"type": "global"},
        {"$set": {"skip_cookie_validation": True, "auto_swap_invalid_cookies": False}},
        upsert=True,
    )

    yield {"stock_id": stock_id, "price": 100}

    # Cleanup
    db.stock.delete_one({"id": stock_id})
    db.store_purchases.delete_many({"user_id": TEST_USER_ID, "product_id": stock_id})
    db.store_purchases.delete_many({"user_id": TEST_USER_ID, "items.product_id": stock_id})
    db.settings.update_one(
        {"type": "global"},
        {"$set": {"skip_cookie_validation": False}},
    )


# -------------------- Basic reachability --------------------
def test_backend_alive(api):
    r = api.get(f"{BASE_URL}/api/store/user/{TEST_USER_ID}")
    assert r.status_code == 200, r.text
    data = r.json()
    assert data.get("email") == TEST_EMAIL


# -------------------- Extension ZIP --------------------
def test_extension_zip_download(api):
    r = api.get(f"{BASE_URL}/extension/ai-bazaar-extension.zip", timeout=30)
    assert r.status_code == 200, f"zip download failed: {r.status_code}"
    ctype = r.headers.get("content-type", "")
    assert "zip" in ctype.lower(), f"unexpected content-type: {ctype}"
    size = len(r.content)
    # ~37KB expected
    assert 20_000 < size < 200_000, f"unexpected zip size: {size}"

    zf = zipfile.ZipFile(io.BytesIO(r.content))
    names = zf.namelist()
    assert "manifest.json" in names, f"manifest.json missing; got {names}"
    manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
    perms = manifest.get("permissions", [])
    hosts = manifest.get("host_permissions", [])
    assert "cookies" in perms, f"cookies permission missing: {perms}"
    joined_hosts = " ".join(hosts)
    assert "magnific.com" in joined_hosts, f"no magnific host permission: {hosts}"
    assert "freepik.com" in joined_hosts, f"no freepik host permission: {hosts}"


# -------------------- End-to-end checkout + retrieval --------------------
def test_e2e_freepik_purchase_and_extension_contract(api, inserted_stock, mongo):
    db = mongo
    stock_id = inserted_stock["stock_id"]
    price = inserted_stock["price"]

    # Snapshot pre-existing purchase ids so we can identify the new one
    pre = api.get(f"{BASE_URL}/api/store/user/{TEST_USER_ID}/purchases")
    assert pre.status_code == 200, pre.text
    pre_ids = {p.get("id") for p in pre.json().get("purchases", [])}

    # Ensure balance is enough (topup via mongo if too low)
    user = db.store_users.find_one({"id": TEST_USER_ID})
    if user and user.get("balance", 0) < price:
        db.store_users.update_one(
            {"id": TEST_USER_ID}, {"$inc": {"balance": price + 100}}
        )

    checkout_payload = {
        "user_id": TEST_USER_ID,
        "items": [{"product_id": stock_id, "price": price, "quantity": 1}],
        "payment_method": "balance",
        "total": price,
        "folder_id": "freepik-main",
    }
    r = api.post(f"{BASE_URL}/api/store/checkout", json=checkout_payload, timeout=60)
    assert r.status_code == 200, f"checkout failed: {r.status_code} {r.text}"
    body = r.json()
    assert body.get("success") is True, body
    assert body.get("items_count", 0) >= 1, body

    # (d) Purchases list must contain a new one with has_credentials:True
    r2 = api.get(f"{BASE_URL}/api/store/user/{TEST_USER_ID}/purchases")
    assert r2.status_code == 200
    purchases = r2.json().get("purchases", [])
    new_purchases = [p for p in purchases if p.get("id") not in pre_ids]
    assert new_purchases, "No new purchase appeared after checkout"

    new_purchase = new_purchases[0]
    # Extension gate check — exact field name matters
    assert new_purchase.get("has_credentials") is True, (
        f"has_credentials missing/false on list: {new_purchase}"
    )
    # list view should NOT leak credentials
    assert "credentials" not in new_purchase, "raw credentials leaked in list view"

    purchase_id = new_purchase["id"]

    # (e) Detail endpoint contract for the extension
    r3 = api.get(f"{BASE_URL}/api/store/user/{TEST_USER_ID}/purchases/{purchase_id}")
    assert r3.status_code == 200, r3.text
    detail = r3.json()

    assert "cookie_content" in detail, f"cookie_content missing at top-level: keys={list(detail.keys())}"
    cookie_content = detail["cookie_content"]
    assert isinstance(cookie_content, str), f"cookie_content not a string: {type(cookie_content)}"
    assert cookie_content, "cookie_content is empty — extension has nothing to inject"

    # Must be plain Netscape text — has tabs and newlines
    has_tab = "\t" in cookie_content
    has_newline = "\n" in cookie_content
    has_magnific = "magnific.com" in cookie_content

    # Reject if base64 (no tabs/newlines and matches base64 charset)
    import re
    is_base64_only = (
        not has_tab
        and not has_newline
        and re.fullmatch(r"[A-Za-z0-9+/=\r]+", cookie_content) is not None
    )

    assert not is_base64_only, (
        f"BUG: cookie_content is base64-encoded, not plain Netscape TSV. "
        f"First 120 chars: {cookie_content[:120]!r}"
    )
    assert has_tab and has_newline, (
        f"BUG: cookie_content missing tabs/newlines expected in Netscape format. "
        f"First 120 chars: {cookie_content[:120]!r}"
    )
    assert has_magnific, (
        f"BUG: cookie_content does not contain 'magnific.com'. "
        f"First 200 chars: {cookie_content[:200]!r}"
    )
