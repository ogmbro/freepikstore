"""
Freepik Downloader - Using curl_cffi for TLS fingerprint impersonation
Bypasses Freepik's bot detection by mimicking Chrome's TLS fingerprint
"""

import os
import re
import asyncio
import logging
from typing import Optional, Dict, List, Any
from curl_cffi import requests as curl_requests

logger = logging.getLogger(__name__)

FREEPIK_API_KEY = os.environ.get('FREEPIK_API_KEY', '')
FREEPIK_API_BASE = "https://api.freepik.com/v1"

# Global state for cookies and proxy
_cookies = {}
_proxy = None


def extract_resource_id(url: str) -> Optional[str]:
    """Extract resource ID from Freepik URL"""
    match = re.search(r'_(\d+)\.htm', url)
    return match.group(1) if match else None


def set_cookies_from_string(cookie_string: str):
    """Set cookies from a string (KEY=value; KEY2=value2 format)"""
    global _cookies
    _cookies = {}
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
    
    # Parse proxy string
    if proxy_string.startswith('http'):
        _proxy = proxy_string
    else:
        parts = proxy_string.split(':')
        if len(parts) == 4:
            # Format: host:port:user:pass
            host, port, user, passwd = parts
            _proxy = f"http://{user}:{passwd}@{host}:{port}"
        elif len(parts) == 2:
            # Format: host:port (no auth)
            host, port = parts
            _proxy = f"http://{host}:{port}"
        else:
            _proxy = proxy_string
    
    logger.info(f"[FREEPIK-DL] Proxy configured")


def set_api_key(api_key: str):
    """Set API key programmatically"""
    global FREEPIK_API_KEY
    FREEPIK_API_KEY = api_key


def _make_request(url: str, method: str = "GET", cookies: dict = None, headers: dict = None, **kwargs) -> curl_requests.Response:
    """Make a request using curl_cffi with Chrome TLS fingerprint"""
    default_headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
    }
    if headers:
        default_headers.update(headers)
    
    proxies = None
    if _proxy:
        proxies = {'http': _proxy, 'https': _proxy}
    
    return curl_requests.request(
        method,
        url,
        impersonate='chrome120',
        headers=default_headers,
        cookies=cookies or _cookies,
        proxies=proxies,
        timeout=30,
        **kwargs
    )


async def extract_asset_info(url: str) -> Dict[str, Any]:
    """
    Extract asset info from Freepik API
    Returns: { title, thumbnailUrl, isPremium, resourceId, formats, originalUrl }
    """
    if "freepik.com" not in url:
        raise Exception("Please provide a valid Freepik URL")
    
    resource_id = extract_resource_id(url)
    if not resource_id:
        raise Exception("Could not extract resource ID from this URL")
    
    # Try to get info from API if key is available
    if FREEPIK_API_KEY:
        try:
            resp = _make_request(
                f"{FREEPIK_API_BASE}/resources/{resource_id}",
                headers={"x-freepik-api-key": FREEPIK_API_KEY}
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
    Download asset - tries API first, then direct download with cookies
    Returns: { buffer, filename }
    """
    logger.info(f"[FREEPIK-DL] download_asset called: resource_id={resource_id}, format={selected_format}")
    
    # Try API download first (if API key is set)
    if FREEPIK_API_KEY:
        logger.info(f"[FREEPIK-DL] Trying API download...")
        try:
            resp = _make_request(
                f"{FREEPIK_API_BASE}/resources/{resource_id}/download",
                headers={"x-freepik-api-key": FREEPIK_API_KEY}
            )
            logger.info(f"[FREEPIK-DL] API response: {resp.status_code}")
            
            if resp.status_code == 200:
                download_data = resp.json()
                file_url = download_data.get("data", {}).get("url")
                filename = download_data.get("data", {}).get("filename") or f"freepik_{resource_id}.zip"
                
                if file_url:
                    logger.info(f"[FREEPIK-DL] Got file URL from API, downloading...")
                    file_resp = _make_request(file_url)
                    if file_resp.status_code == 200:
                        logger.info(f"[FREEPIK-DL] Downloaded {len(file_resp.content)} bytes via API")
                        return {"buffer": file_resp.content, "filename": filename}
            else:
                logger.info(f"[FREEPIK-DL] API returned {resp.status_code}, trying cookie-based download")
        except Exception as e:
            logger.info(f"[FREEPIK-DL] API error: {e}")
    else:
        logger.info("[FREEPIK-DL] No API key, skipping API download")
    
    # Try cookie-based download using internal endpoints
    logger.info("[FREEPIK-DL] Trying cookie-based download...")
    
    if not _cookies:
        logger.error("[FREEPIK-DL] No cookies set, cannot download")
        raise Exception("No valid cookies available for download")
    
    if not _proxy:
        logger.warning("[FREEPIK-DL] No proxy set, download may fail due to IP blocking")
    
    # Method 1: Try the download endpoint directly
    download_result = await _try_download_endpoint(resource_id, original_url, selected_format)
    if download_result:
        return download_result
    
    # Method 2: Try extracting download link from page
    download_result = await _try_page_scraping(resource_id, original_url, selected_format)
    if download_result:
        return download_result
    
    raise Exception("Could not download this asset. All methods failed.")


async def _try_download_endpoint(resource_id: str, original_url: str, selected_format: str = None) -> Optional[Dict[str, Any]]:
    """Try downloading via internal Freepik download endpoint"""
    try:
        # Freepik internal download URL format
        # Try multiple endpoint patterns
        endpoints = [
            f"https://www.freepik.com/download-file/{resource_id}",
            f"https://www.freepik.com/xhr/download/{resource_id}",
        ]
        
        headers = {
            'Accept': 'application/json, text/plain, */*',
            'Referer': original_url,
            'Origin': 'https://www.freepik.com',
        }
        
        for endpoint in endpoints:
            logger.info(f"[FREEPIK-DL] Trying endpoint: {endpoint}")
            resp = _make_request(endpoint, headers=headers)
            logger.info(f"[FREEPIK-DL] Endpoint response: {resp.status_code}")
            
            if resp.status_code == 200:
                content_type = resp.headers.get('content-type', '')
                
                # Check if it's JSON with download URL
                if 'application/json' in content_type:
                    data = resp.json()
                    download_url = data.get('url') or data.get('download_url') or data.get('data', {}).get('url')
                    if download_url:
                        logger.info(f"[FREEPIK-DL] Got download URL from endpoint")
                        file_resp = _make_request(download_url)
                        if file_resp.status_code == 200:
                            filename = _extract_filename(file_resp, resource_id, selected_format)
                            return {"buffer": file_resp.content, "filename": filename}
                
                # Check if it's a direct file download
                elif 'application/octet-stream' in content_type or 'image/' in content_type or 'application/zip' in content_type:
                    filename = _extract_filename(resp, resource_id, selected_format)
                    return {"buffer": resp.content, "filename": filename}
                
                # Check if it's a redirect
                elif resp.headers.get('location'):
                    redirect_url = resp.headers['location']
                    logger.info(f"[FREEPIK-DL] Following redirect...")
                    file_resp = _make_request(redirect_url)
                    if file_resp.status_code == 200:
                        filename = _extract_filename(file_resp, resource_id, selected_format)
                        return {"buffer": file_resp.content, "filename": filename}
        
        return None
        
    except Exception as e:
        logger.error(f"[FREEPIK-DL] Download endpoint error: {e}")
        return None


async def _try_page_scraping(resource_id: str, original_url: str, selected_format: str = None) -> Optional[Dict[str, Any]]:
    """Try extracting download link from asset page"""
    try:
        logger.info(f"[FREEPIK-DL] Trying page scraping...")
        
        resp = _make_request(original_url)
        if resp.status_code != 200:
            logger.error(f"[FREEPIK-DL] Failed to load page: {resp.status_code}")
            return None
        
        html = resp.text
        
        # Look for CDN download links in the page
        cdn_patterns = [
            r'https://[^"\']*downloadscdn[^"\']*',
            r'https://[^"\']*download[^"\']*freepik[^"\']*',
            r'"download_url"\s*:\s*"([^"]+)"',
            r'"url"\s*:\s*"(https://[^"]*cdn[^"]*)"',
        ]
        
        for pattern in cdn_patterns:
            matches = re.findall(pattern, html)
            for match in matches:
                url = match if isinstance(match, str) else match
                if 'cdn' in url.lower() or 'download' in url.lower():
                    logger.info(f"[FREEPIK-DL] Found potential download URL")
                    try:
                        file_resp = _make_request(url)
                        if file_resp.status_code == 200 and len(file_resp.content) > 1000:
                            filename = _extract_filename(file_resp, resource_id, selected_format)
                            return {"buffer": file_resp.content, "filename": filename}
                    except:
                        continue
        
        # Look for __NEXT_DATA__ JSON
        next_data_match = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.+?)</script>', html)
        if next_data_match:
            try:
                import json
                next_data = json.loads(next_data_match.group(1))
                # Navigate through the data to find download URLs
                props = next_data.get('props', {}).get('pageProps', {})
                resource = props.get('resource', {}) or props.get('data', {})
                
                # Check for download URL in resource data
                download_url = resource.get('download', {}).get('url')
                if download_url:
                    logger.info(f"[FREEPIK-DL] Found download URL in page data")
                    file_resp = _make_request(download_url)
                    if file_resp.status_code == 200:
                        filename = _extract_filename(file_resp, resource_id, selected_format)
                        return {"buffer": file_resp.content, "filename": filename}
            except Exception as e:
                logger.warning(f"[FREEPIK-DL] Failed to parse __NEXT_DATA__: {e}")
        
        return None
        
    except Exception as e:
        logger.error(f"[FREEPIK-DL] Page scraping error: {e}")
        return None


def _extract_filename(response, resource_id: str, selected_format: str = None) -> str:
    """Extract filename from response headers or generate one"""
    # Try content-disposition header
    cd = response.headers.get('content-disposition', '')
    if cd:
        match = re.search(r'filename="?([^";\n]+)"?', cd)
        if match:
            return match.group(1)
    
    # Try to determine extension from content-type
    content_type = response.headers.get('content-type', '')
    ext = 'zip'
    if 'image/jpeg' in content_type or 'image/jpg' in content_type:
        ext = 'jpg'
    elif 'image/png' in content_type:
        ext = 'png'
    elif 'application/postscript' in content_type or 'eps' in content_type.lower():
        ext = 'eps'
    elif 'image/svg' in content_type:
        ext = 'svg'
    elif selected_format:
        ext = selected_format.lower()
    
    return f"freepik_{resource_id}.{ext}"


async def download_preview_image(image_url: str, title: str) -> Dict[str, Any]:
    """Download preview image"""
    resp = _make_request(image_url)
    if resp.status_code != 200:
        raise Exception("Failed to fetch the preview image")
    
    ext = image_url.split(".")[-1].split("?")[0] if "." in image_url else "jpg"
    safe_title = re.sub(r'[^a-zA-Z0-9_-]', '_', title)[:80]
    filename = f"{safe_title}_preview.{ext}"
    
    return {"buffer": resp.content, "filename": filename}
