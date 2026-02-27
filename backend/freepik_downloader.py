"""
Freepik Downloader - Pure Python implementation
Uses curl_cffi with browser impersonation to download premium assets
NO Node.js or Puppeteer required - works in any Python environment
"""

import os
import re
import json
import asyncio
import logging
from typing import Optional, Dict, Any
from curl_cffi import requests as curl_requests
from urllib.parse import urljoin, urlparse

logger = logging.getLogger(__name__)

FREEPIK_API_KEY = os.environ.get('FREEPIK_API_KEY', '')
FREEPIK_API_BASE = "https://api.freepik.com/v1"

# Global state
_cookies = {}
_cookies_string = ""
_proxy = None


def extract_resource_id(url: str) -> Optional[str]:
    """Extract resource ID from Freepik URL"""
    match = re.search(r'_(\d+)\.htm', url)
    return match.group(1) if match else None


def set_cookies_from_string(cookie_string: str):
    """Set cookies from a string (KEY=value; KEY2=value2 format)"""
    global _cookies, _cookies_string
    _cookies = {}
    _cookies_string = cookie_string
    for c in cookie_string.split("; "):
        if "=" in c:
            eq_idx = c.index("=")
            _cookies[c[:eq_idx]] = c[eq_idx + 1:]
    logger.info(f"[FREEPIK-DL] Set {len(_cookies)} cookies")


def set_proxy(proxy_string: str):
    """Set proxy in format ip:port:user:pass or http://user:pass@host:port"""
    global _proxy
    if not proxy_string:
        _proxy = None
        return
    
    # Normalize proxy format
    if proxy_string.startswith('http'):
        _proxy = proxy_string
    else:
        parts = proxy_string.split(':')
        if len(parts) == 4:
            host, port, user, passwd = parts
            _proxy = f"http://{user}:{passwd}@{host}:{port}"
        elif len(parts) == 2:
            host, port = parts
            _proxy = f"http://{host}:{port}"
        else:
            _proxy = proxy_string
    
    logger.info(f"[FREEPIK-DL] Proxy configured")


def set_api_key(api_key: str):
    """Set API key programmatically"""
    global FREEPIK_API_KEY
    FREEPIK_API_KEY = api_key


async def extract_asset_info(url: str) -> Dict[str, Any]:
    """Extract asset info from Freepik API"""
    if "freepik.com" not in url:
        raise Exception("Please provide a valid Freepik URL")
    
    resource_id = extract_resource_id(url)
    if not resource_id:
        raise Exception("Could not extract resource ID from this URL")
    
    # Try to get info from API if key is available
    if FREEPIK_API_KEY:
        try:
            headers = {"x-freepik-api-key": FREEPIK_API_KEY}
            proxies = {'http': _proxy, 'https': _proxy} if _proxy else None
            
            resp = curl_requests.get(
                f"{FREEPIK_API_BASE}/resources/{resource_id}",
                headers=headers,
                proxies=proxies,
                impersonate='chrome120',
                timeout=30
            )
            
            if resp.status_code == 200:
                detail_data = resp.json()
                resource = detail_data.get("data", {})
                
                title = resource.get("name") or resource.get("title") or "Freepik Asset"
                thumbnail_url = (
                    resource.get("image", {}).get("source", {}).get("url") or
                    resource.get("preview", {}).get("url") or
                    resource.get("thumbnail", {}).get("url") or
                    ""
                )
                is_premium = resource.get("premium") == True
                
                formats = []
                available_formats = resource.get("available_formats", {})
                if available_formats:
                    for format_name in available_formats.keys():
                        formats.append({"id": f"fmt_{format_name}", "name": format_name.upper()})
                
                if not formats:
                    formats.append({"id": "fmt_default", "name": "DOWNLOAD"})
                
                return {
                    "title": title,
                    "thumbnailUrl": thumbnail_url,
                    "isPremium": is_premium,
                    "resourceId": resource_id,
                    "formats": formats,
                    "originalUrl": url
                }
        except Exception as e:
            logger.warning(f"[FREEPIK-DL] API info fetch failed: {e}")
    
    # Fallback: Return basic info
    return {
        "title": "Freepik Asset",
        "thumbnailUrl": "",
        "isPremium": True,
        "resourceId": resource_id,
        "formats": [{"id": "fmt_default", "name": "DOWNLOAD"}],
        "originalUrl": url
    }


async def download_asset(resource_id: str, original_url: str, selected_format: str = None) -> Dict[str, Any]:
    """
    Download asset using Puppeteer (Node.js)
    Returns: { buffer, filename }
    """
    import asyncio
    
    logger.info(f"[FREEPIK-DL] download_asset called: resource_id={resource_id}, format={selected_format}")
    
    # Helper to run blocking curl requests in executor
    loop = asyncio.get_event_loop()
    
    def sync_curl_get(url, **kwargs):
        return curl_requests.get(url, **kwargs)
    
    # First try API download (works for non-premium or if user has premium API key)
    if FREEPIK_API_KEY:
        logger.info(f"[FREEPIK-DL] Trying API download first...")
        try:
            headers = {"x-freepik-api-key": FREEPIK_API_KEY}
            proxies = {'http': _proxy, 'https': _proxy} if _proxy else None
            
            # Run in executor to not block
            resp = await loop.run_in_executor(None, lambda: sync_curl_get(
                f"{FREEPIK_API_BASE}/resources/{resource_id}/download",
                headers=headers,
                proxies=proxies,
                impersonate='chrome120',
                timeout=30
            ))
            
            if resp.status_code == 200:
                download_data = resp.json()
                file_url = download_data.get("data", {}).get("url")
                filename = download_data.get("data", {}).get("filename") or f"freepik_{resource_id}.zip"
                
                if file_url:
                    logger.info(f"[FREEPIK-DL] Got file URL from API, downloading...")
                    file_resp = await loop.run_in_executor(None, lambda: sync_curl_get(
                        file_url, impersonate='chrome120', proxies=proxies, timeout=60
                    ))
                    if file_resp.status_code == 200:
                        logger.info(f"[FREEPIK-DL] Downloaded {len(file_resp.content)} bytes via API")
                        return {"buffer": file_resp.content, "filename": filename}
                    else:
                        logger.info(f"[FREEPIK-DL] API file download returned {file_resp.status_code}")
            else:
                logger.info(f"[FREEPIK-DL] API returned {resp.status_code}: {resp.text[:200]}, falling back to Puppeteer")
        except Exception as e:
            logger.info(f"[FREEPIK-DL] API error: {e}, falling back to Puppeteer")
    
    # Use Puppeteer for premium downloads
    logger.info("[FREEPIK-DL] Using Puppeteer for download...")
    
    if not _cookies:
        logger.error("[FREEPIK-DL] No cookies set")
        return {"error": "No cookies configured. Add Freepik cookies in admin panel."}
    
    # Prepare options for Node.js script
    options = {
        "url": original_url,
        "resourceId": resource_id,
        "cookies": _cookies,
        "proxy": _proxy,
        "format": selected_format.lower() if selected_format else "jpg"
    }
    
    try:
        # Call Node.js Puppeteer script - ASYNC to not block the bot
        script_path = os.path.join(os.path.dirname(__file__), 'freepik_puppeteer.js')
        
        logger.info(f"[FREEPIK-DL] Calling Puppeteer script (async)...")
        
        # Use asyncio subprocess to not block the event loop
        import asyncio
        process = await asyncio.create_subprocess_exec(
            'node', script_path, json.dumps(options),
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            cwd=os.path.dirname(__file__)
        )
        
        try:
            stdout, stderr = await asyncio.wait_for(process.communicate(), timeout=120)
            stdout = stdout.decode('utf-8', errors='replace')
            stderr = stderr.decode('utf-8', errors='replace')
        except asyncio.TimeoutError:
            process.kill()
            await process.wait()
            logger.error("[FREEPIK-DL] Puppeteer timed out")
            return {"error": "Download timed out (120s)"}
        
        # Parse output - look for JSON result at the end
        output_lines = stdout.strip().split('\n')
        json_result = None
        
        for line in reversed(output_lines):
            try:
                json_result = json.loads(line)
                break
            except json.JSONDecodeError:
                continue
        
        if not json_result:
            error_detail = f"Puppeteer output parsing failed. stdout: {stdout[:500]}, stderr: {stderr[:500]}"
            logger.error(f"[FREEPIK-DL] {error_detail}")
            return {"error": error_detail}
        
        if not json_result.get('success'):
            error_msg = json_result.get('error', 'Unknown error from Puppeteer')
            logger.error(f"[FREEPIK-DL] Puppeteer error: {error_msg}")
            return {"error": f"Puppeteer: {error_msg}"}
        
        download_url = json_result.get('downloadUrl')
        filename = json_result.get('filename', f'freepik_{resource_id}.{selected_format or "jpg"}')
        
        logger.info(f"[FREEPIK-DL] Got download URL from Puppeteer, fetching file...")
        
        # Download the actual file using curl_cffi (with proxy) - run in executor
        proxies = {'http': _proxy, 'https': _proxy} if _proxy else None
        file_resp = await loop.run_in_executor(None, lambda: sync_curl_get(
            download_url,
            impersonate='chrome120',
            proxies=proxies,
            timeout=120
        ))
        
        if file_resp.status_code != 200:
            return {"error": f"File download failed: HTTP {file_resp.status_code}"}
        
        logger.info(f"[FREEPIK-DL] Downloaded {len(file_resp.content)} bytes")
        
        return {"buffer": file_resp.content, "filename": filename}
        
    except asyncio.TimeoutError:
        logger.error("[FREEPIK-DL] Puppeteer timed out")
        return {"error": "Download timed out (120s)"}
    except Exception as e:
        logger.error(f"[FREEPIK-DL] Error: {e}")
        import traceback
        traceback.print_exc()
        return {"error": str(e)}


async def download_preview_image(image_url: str, title: str) -> Dict[str, Any]:
    """Download preview image - non-blocking"""
    import asyncio
    loop = asyncio.get_event_loop()
    
    proxies = {'http': _proxy, 'https': _proxy} if _proxy else None
    
    def sync_get():
        return curl_requests.get(image_url, impersonate='chrome120', proxies=proxies, timeout=30)
    
    resp = await loop.run_in_executor(None, sync_get)
    
    if resp.status_code != 200:
        raise Exception("Failed to fetch the preview image")
    
    ext = image_url.split(".")[-1].split("?")[0] if "." in image_url else "jpg"
    safe_title = re.sub(r'[^a-zA-Z0-9_-]', '_', title)[:80]
    filename = f"{safe_title}_preview.{ext}"
    
    return {"buffer": resp.content, "filename": filename}
