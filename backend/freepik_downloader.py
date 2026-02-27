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
    Uses Freepik's internal /api/regular/download endpoint with cookie authentication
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
    
    # First try official API download (if API key available)
    if FREEPIK_API_KEY:
        logger.info(f"[FREEPIK-DL] Trying official API download first...")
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
                        logger.info(f"[FREEPIK-DL] Downloaded {len(file_resp.content)} bytes via official API")
                        return {"buffer": file_resp.content, "filename": filename}
            else:
                logger.info(f"[FREEPIK-DL] Official API returned {resp.status_code}, trying cookie-based download...")
        except Exception as e:
            logger.info(f"[FREEPIK-DL] Official API error: {e}, trying cookie-based download...")
    
    # Cookie-based download using Freepik's internal API
    logger.info("[FREEPIK-DL] Using cookie-based download via /api/regular/download...")
    
    if not _cookies:
        logger.error("[FREEPIK-DL] No cookies set")
        return {"error": "No cookies configured. Add Freepik cookies in admin panel."}
    
    try:
        # Build headers that mimic a real browser
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'application/json, text/plain, */*',
            'Accept-Language': 'en-US,en;q=0.9',
            'Accept-Encoding': 'gzip, deflate, br',
            'Referer': original_url,
            'Origin': 'https://www.freepik.com',
            'Cookie': _cookies_string,
            'Sec-Fetch-Dest': 'empty',
            'Sec-Fetch-Mode': 'cors',
            'Sec-Fetch-Site': 'same-origin',
            'Sec-Ch-Ua': '"Not_A Brand";v="8", "Chromium";v="120", "Google Chrome";v="120"',
            'Sec-Ch-Ua-Mobile': '?0',
            'Sec-Ch-Ua-Platform': '"Windows"',
        }
        
        filename = f"freepik_{resource_id}.{fmt}"
        
        # Step 1: Use Freepik's internal download API endpoint
        # Build query parameters as Freepik expects them
        params = {
            'resource': resource_id,
            'file': fmt,
            'locale': 'en',
            'action': 'download',
        }
        
        query_string = "&".join([f"{k}={v}" for k, v in params.items()])
        download_api_url = f"https://www.freepik.com/api/regular/download?{query_string}"
        
        logger.info(f"[FREEPIK-DL] Step 1: Calling internal download API...")
        logger.info(f"[FREEPIK-DL] URL: {download_api_url}")
        
        resp = await loop.run_in_executor(None, lambda: sync_curl_get(
            download_api_url,
            headers=headers,
            proxies=proxies,
            impersonate='chrome120',
            timeout=30,
            allow_redirects=False
        ))
        
        logger.info(f"[FREEPIK-DL] Download API returned {resp.status_code}")
        
        # Parse response
        if resp.status_code == 200:
            try:
                data = resp.json()
                logger.info(f"[FREEPIK-DL] Response: {str(data)[:200]}")
                
                # Get signed URL from response
                signed_url = data.get('signedUrl') or data.get('url') or data.get('download_url')
                if signed_url:
                    logger.info(f"[FREEPIK-DL] Got signed URL, downloading file...")
                    
                    # Download the actual file
                    file_headers = {
                        'User-Agent': headers['User-Agent'],
                        'Accept': '*/*',
                        'Referer': 'https://www.freepik.com/',
                    }
                    
                    file_resp = await loop.run_in_executor(None, lambda: sync_curl_get(
                        signed_url,
                        headers=file_headers,
                        proxies=proxies,
                        impersonate='chrome120',
                        timeout=120,
                        allow_redirects=True
                    ))
                    
                    if file_resp.status_code == 200 and len(file_resp.content) > 1000:
                        # Get filename from Content-Disposition if available
                        content_disposition = file_resp.headers.get('Content-Disposition', '')
                        if 'filename=' in content_disposition:
                            match = re.search(r'filename[*]?=["\']?([^"\';]+)', content_disposition)
                            if match:
                                filename = match.group(1).strip()
                        
                        logger.info(f"[FREEPIK-DL] SUCCESS! Downloaded {len(file_resp.content)} bytes")
                        return {"buffer": file_resp.content, "filename": filename}
                    else:
                        logger.warning(f"[FREEPIK-DL] File download failed: status={file_resp.status_code}, size={len(file_resp.content)}")
                else:
                    logger.warning(f"[FREEPIK-DL] No signed URL in response: {data}")
            except json.JSONDecodeError:
                logger.warning(f"[FREEPIK-DL] Invalid JSON response: {resp.text[:200]}")
        
        elif resp.status_code == 401 or resp.status_code == 403:
            logger.warning(f"[FREEPIK-DL] Authentication error - cookie may be invalid or expired")
            return {"error": "Authentication failed. Cookie may be invalid or expired."}
        
        elif resp.status_code == 429:
            logger.warning(f"[FREEPIK-DL] Download limit reached for this account")
            return {"error": "Download limit reached for this account."}
        
        elif resp.status_code == 400:
            logger.info(f"[FREEPIK-DL] Invalid query, trying alternative approach...")
            # Try with different parameters
        
        # Step 2: Try alternative - visit page first to get session, then download
        logger.info(f"[FREEPIK-DL] Step 2: Visiting resource page first...")
        
        page_headers = headers.copy()
        page_headers['Accept'] = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        page_headers['Sec-Fetch-Dest'] = 'document'
        page_headers['Sec-Fetch-Mode'] = 'navigate'
        
        page_resp = await loop.run_in_executor(None, lambda: sync_curl_get(
            original_url,
            headers=page_headers,
            proxies=proxies,
            impersonate='chrome120',
            timeout=30,
            allow_redirects=True
        ))
        
        if page_resp.status_code == 200:
            # Update cookies from page response
            try:
                for name, value in page_resp.cookies.items():
                    _cookies[name] = value
                updated_cookie_string = "; ".join([f"{k}={v}" for k, v in _cookies.items()])
                headers['Cookie'] = updated_cookie_string
            except:
                pass
            
            # Now try the download API again
            logger.info(f"[FREEPIK-DL] Retrying download API with updated session...")
            
            resp2 = await loop.run_in_executor(None, lambda: sync_curl_get(
                download_api_url,
                headers=headers,
                proxies=proxies,
                impersonate='chrome120',
                timeout=30,
                allow_redirects=False
            ))
            
            logger.info(f"[FREEPIK-DL] Retry returned {resp2.status_code}")
            
            if resp2.status_code == 200:
                try:
                    data = resp2.json()
                    signed_url = data.get('signedUrl') or data.get('url')
                    if signed_url:
                        logger.info(f"[FREEPIK-DL] Got signed URL on retry!")
                        
                        file_resp = await loop.run_in_executor(None, lambda: sync_curl_get(
                            signed_url,
                            headers={'User-Agent': headers['User-Agent']},
                            proxies=proxies,
                            impersonate='chrome120',
                            timeout=120
                        ))
                        
                        if file_resp.status_code == 200 and len(file_resp.content) > 1000:
                            logger.info(f"[FREEPIK-DL] SUCCESS! Downloaded {len(file_resp.content)} bytes")
                            return {"buffer": file_resp.content, "filename": filename}
                except:
                    pass
            
            elif resp2.status_code in [401, 403]:
                return {"error": "Authentication failed. Cookie may be invalid or expired."}
            elif resp2.status_code == 429:
                return {"error": "Download limit reached for this account."}
        
        # All methods failed
        logger.error("[FREEPIK-DL] All download methods failed")
        return {"error": "Could not download file. The cookie may be invalid or expired."}
        
        # Step 4: Try direct download with format parameter
        if not download_url:
            logger.info(f"[FREEPIK-DL] Step 4: Trying direct format download...")
            
            format_endpoints = [
                f"https://www.freepik.com/download/{resource_id}/{fmt}",
                f"https://www.freepik.com/download/{resource_id}?format={fmt}",
                f"https://www.freepik.com/api/download/resource/{resource_id}?format={fmt}",
            ]
            
            for endpoint in format_endpoints:
                try:
                    resp = await loop.run_in_executor(None, lambda url=endpoint: sync_curl_get(
                        url,
                        headers=xhr_headers,
                        proxies=proxies,
                        impersonate='chrome120',
                        timeout=60,
                        allow_redirects=True
                    ))
                    
                    logger.info(f"[FREEPIK-DL] Format endpoint returned {resp.status_code}, size={len(resp.content)}")
                    
                    # Check if we got the actual file
                    content_type = resp.headers.get('Content-Type', '')
                    if resp.status_code == 200 and len(resp.content) > 1000:
                        if any(t in content_type for t in ['application/zip', 'image/', 'application/postscript', 'application/octet-stream']):
                            # Got the file directly
                            content_disposition = resp.headers.get('Content-Disposition', '')
                            if 'filename=' in content_disposition:
                                match = re.search(r'filename[*]?=["\']?([^"\';]+)', content_disposition)
                                if match:
                                    filename = match.group(1).strip()
                            logger.info(f"[FREEPIK-DL] Downloaded {len(resp.content)} bytes directly")
                            return {"buffer": resp.content, "filename": filename}
                        
                        # Try parsing as JSON
                        try:
                            data = resp.json()
                            download_url = data.get('url') or data.get('download_url') or data.get('downloadUrl')
                            if download_url:
                                filename = data.get('filename', filename)
                                break
                        except:
                            pass
                except Exception as e:
                    logger.debug(f"[FREEPIK-DL] Format endpoint error: {e}")
                    continue
        
        # Step 5: Download from the URL we found
        if download_url:
            logger.info(f"[FREEPIK-DL] Step 5: Downloading from URL...")
            
            # Handle relative URLs
            if download_url.startswith('/'):
                download_url = f"https://www.freepik.com{download_url}"
            
            # Use standard headers for CDN download
            cdn_headers = {
                'User-Agent': headers['User-Agent'],
                'Accept': '*/*',
                'Accept-Encoding': 'gzip, deflate, br',
                'Referer': 'https://www.freepik.com/',
            }
            
            file_resp = await loop.run_in_executor(None, lambda: sync_curl_get(
                download_url,
                headers=cdn_headers,
                proxies=proxies,
                impersonate='chrome120',
                timeout=120,
                allow_redirects=True
            ))
            
            if file_resp.status_code == 200 and len(file_resp.content) > 1000:
                logger.info(f"[FREEPIK-DL] Downloaded {len(file_resp.content)} bytes")
                
                # Get filename from headers
                content_disposition = file_resp.headers.get('Content-Disposition', '')
                if 'filename=' in content_disposition:
                    match = re.search(r'filename[*]?=["\']?([^"\';]+)', content_disposition)
                    if match:
                        filename = match.group(1).strip()
                
                return {"buffer": file_resp.content, "filename": filename}
            else:
                logger.warning(f"[FREEPIK-DL] Download failed: status={file_resp.status_code}, size={len(file_resp.content)}")
        
        # All methods failed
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
