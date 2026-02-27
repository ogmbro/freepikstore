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
    Download asset using pure Python - NO Node.js required
    Uses curl_cffi with browser impersonation to bypass bot detection
    Returns: { buffer, filename } or { error }
    """
    logger.info(f"[FREEPIK-DL] download_asset called: resource_id={resource_id}, format={selected_format}")
    
    loop = asyncio.get_event_loop()
    proxies = {'http': _proxy, 'https': _proxy} if _proxy else None
    fmt = (selected_format or "jpg").lower()
    
    def sync_curl_get(url, **kwargs):
        return curl_requests.get(url, **kwargs)
    
    def sync_curl_post(url, **kwargs):
        return curl_requests.post(url, **kwargs)
    
    # First try API download (works for non-premium or if user has premium API key)
    if FREEPIK_API_KEY:
        logger.info(f"[FREEPIK-DL] Trying API download first...")
        try:
            headers = {"x-freepik-api-key": FREEPIK_API_KEY}
            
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
                        file_url, impersonate='chrome120', proxies=proxies, timeout=120
                    ))
                    if file_resp.status_code == 200:
                        logger.info(f"[FREEPIK-DL] Downloaded {len(file_resp.content)} bytes via API")
                        return {"buffer": file_resp.content, "filename": filename}
            else:
                logger.info(f"[FREEPIK-DL] API returned {resp.status_code}, trying cookie-based download...")
        except Exception as e:
            logger.info(f"[FREEPIK-DL] API error: {e}, trying cookie-based download...")
    
    # Pure Python cookie-based download (replaces Puppeteer)
    logger.info("[FREEPIK-DL] Using Python cookie-based download...")
    
    if not _cookies:
        logger.error("[FREEPIK-DL] No cookies set")
        return {"error": "No cookies configured. Add Freepik cookies in admin panel."}
    
    try:
        # Build headers that mimic a real browser
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
            'Accept-Encoding': 'gzip, deflate, br',
            'Referer': 'https://www.freepik.com/',
            'Origin': 'https://www.freepik.com',
            'Cookie': _cookies_string,
            'Sec-Fetch-Dest': 'document',
            'Sec-Fetch-Mode': 'navigate',
            'Sec-Fetch-Site': 'same-origin',
            'Sec-Ch-Ua': '"Not_A Brand";v="8", "Chromium";v="120", "Google Chrome";v="120"',
            'Sec-Ch-Ua-Mobile': '?0',
            'Sec-Ch-Ua-Platform': '"Windows"',
        }
        
        # Step 1: Visit the resource page to get session/tokens
        logger.info(f"[FREEPIK-DL] Step 1: Visiting resource page...")
        page_resp = await loop.run_in_executor(None, lambda: sync_curl_get(
            original_url,
            headers=headers,
            proxies=proxies,
            impersonate='chrome120',
            timeout=30,
            allow_redirects=True
        ))
        
        if page_resp.status_code != 200:
            logger.warning(f"[FREEPIK-DL] Page visit returned {page_resp.status_code}")
        
        # Update cookies from response
        response_cookies = page_resp.cookies
        for cookie in response_cookies:
            _cookies[cookie.name] = cookie.value
        
        # Rebuild cookie string
        updated_cookie_string = "; ".join([f"{k}={v}" for k, v in _cookies.items()])
        headers['Cookie'] = updated_cookie_string
        
        # Step 2: Try different download endpoints
        download_endpoints = [
            # Direct download API endpoint
            f"https://www.freepik.com/api/download/resource/{resource_id}?format={fmt}",
            f"https://www.freepik.com/download/{resource_id}/{fmt}",
            # Legacy download endpoint
            f"https://www.freepik.com/_xhr/download/{resource_id}?format={fmt}",
            # Another common endpoint
            f"https://contributor.freepik.com/api/download/{resource_id}?format={fmt}",
        ]
        
        # Try XHR headers for API calls
        xhr_headers = headers.copy()
        xhr_headers.update({
            'X-Requested-With': 'XMLHttpRequest',
            'Accept': 'application/json, text/plain, */*',
            'Content-Type': 'application/json',
        })
        
        download_url = None
        filename = f"freepik_{resource_id}.{fmt}"
        
        # Step 2a: Try to find download button/link in the page
        page_content = page_resp.text
        
        # Look for download URL patterns in the page
        download_patterns = [
            r'"downloadUrl"\s*:\s*"([^"]+)"',
            r'"download_url"\s*:\s*"([^"]+)"',
            r'data-download-url="([^"]+)"',
            r'href="(https://[^"]*download[^"]*)"',
            r'"url"\s*:\s*"(https://[^"]*(?:contributor|cdn)[^"]*\.(?:zip|eps|ai|psd|jpg|png)[^"]*)"',
        ]
        
        for pattern in download_patterns:
            match = re.search(pattern, page_content, re.IGNORECASE)
            if match:
                potential_url = match.group(1).replace('\\/', '/').replace('\\u0026', '&')
                if 'download' in potential_url.lower() or any(ext in potential_url.lower() for ext in ['.zip', '.eps', '.ai', '.psd', '.jpg', '.png']):
                    download_url = potential_url
                    logger.info(f"[FREEPIK-DL] Found download URL in page content")
                    break
        
        # Step 2b: Try API endpoints if no URL found in page
        if not download_url:
            logger.info(f"[FREEPIK-DL] Step 2b: Trying API endpoints...")
            
            for endpoint in download_endpoints:
                try:
                    resp = await loop.run_in_executor(None, lambda url=endpoint: sync_curl_get(
                        url,
                        headers=xhr_headers,
                        proxies=proxies,
                        impersonate='chrome120',
                        timeout=30,
                        allow_redirects=False
                    ))
                    
                    logger.info(f"[FREEPIK-DL] Endpoint {endpoint[:60]}... returned {resp.status_code}")
                    
                    # Check for redirect to download URL
                    if resp.status_code in [301, 302, 303, 307, 308]:
                        download_url = resp.headers.get('Location')
                        if download_url:
                            logger.info(f"[FREEPIK-DL] Got redirect to download URL")
                            break
                    
                    # Check for JSON response with download URL
                    if resp.status_code == 200:
                        try:
                            data = resp.json()
                            download_url = (
                                data.get('url') or 
                                data.get('download_url') or 
                                data.get('downloadUrl') or
                                data.get('data', {}).get('url') or
                                data.get('data', {}).get('download_url')
                            )
                            if download_url:
                                filename = data.get('filename') or data.get('data', {}).get('filename') or filename
                                logger.info(f"[FREEPIK-DL] Got download URL from JSON response")
                                break
                        except:
                            # Not JSON, maybe direct file download
                            content_type = resp.headers.get('Content-Type', '')
                            if 'application/zip' in content_type or 'image/' in content_type or 'application/postscript' in content_type:
                                logger.info(f"[FREEPIK-DL] Direct file download from endpoint")
                                return {"buffer": resp.content, "filename": filename}
                            
                except Exception as e:
                    logger.warning(f"[FREEPIK-DL] Endpoint error: {e}")
                    continue
        
        # Step 2c: Try POST request to download endpoint
        if not download_url:
            logger.info(f"[FREEPIK-DL] Step 2c: Trying POST download...")
            try:
                post_data = {"resource_id": resource_id, "format": fmt}
                resp = await loop.run_in_executor(None, lambda: sync_curl_post(
                    f"https://www.freepik.com/api/download/resource/{resource_id}",
                    headers=xhr_headers,
                    json=post_data,
                    proxies=proxies,
                    impersonate='chrome120',
                    timeout=30
                ))
                
                if resp.status_code == 200:
                    try:
                        data = resp.json()
                        download_url = data.get('url') or data.get('download_url') or data.get('downloadUrl')
                        if download_url:
                            filename = data.get('filename', filename)
                            logger.info(f"[FREEPIK-DL] Got download URL from POST request")
                    except:
                        pass
            except Exception as e:
                logger.warning(f"[FREEPIK-DL] POST download error: {e}")
        
        # Step 3: Download the file from the URL
        if download_url:
            logger.info(f"[FREEPIK-DL] Step 3: Downloading file from URL...")
            
            # Handle relative URLs
            if download_url.startswith('/'):
                download_url = f"https://www.freepik.com{download_url}"
            
            file_resp = await loop.run_in_executor(None, lambda: sync_curl_get(
                download_url,
                headers=headers,
                proxies=proxies,
                impersonate='chrome120',
                timeout=120,
                allow_redirects=True
            ))
            
            if file_resp.status_code == 200:
                content_length = len(file_resp.content)
                if content_length > 1000:  # Minimum file size check
                    logger.info(f"[FREEPIK-DL] Downloaded {content_length} bytes")
                    
                    # Try to get filename from Content-Disposition header
                    content_disposition = file_resp.headers.get('Content-Disposition', '')
                    if 'filename=' in content_disposition:
                        match = re.search(r'filename[*]?=["\']?([^"\';]+)', content_disposition)
                        if match:
                            filename = match.group(1).strip()
                    
                    return {"buffer": file_resp.content, "filename": filename}
                else:
                    logger.warning(f"[FREEPIK-DL] File too small ({content_length} bytes), likely an error page")
            else:
                logger.warning(f"[FREEPIK-DL] File download returned {file_resp.status_code}")
        
        # If all methods failed, return error
        logger.error("[FREEPIK-DL] All download methods failed")
        return {"error": "Could not download file. The cookie may be invalid or expired."}
        
    except asyncio.TimeoutError:
        logger.error("[FREEPIK-DL] Download timed out")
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
