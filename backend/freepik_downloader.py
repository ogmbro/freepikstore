"""
Freepik Downloader - Exact port from TypeScript
Uses Puppeteer-style browser automation with CDP for download interception
"""

import os
import re
import asyncio
import aiohttp
import logging
from typing import Optional, Dict, List, Any

logger = logging.getLogger(__name__)

# Try to import pyppeteer first, fall back to playwright
try:
    from pyppeteer import launch as pyppeteer_launch
    PYPPETEER_AVAILABLE = True
except ImportError:
    PYPPETEER_AVAILABLE = False

try:
    from playwright.async_api import async_playwright
    PLAYWRIGHT_AVAILABLE = True
except ImportError:
    PLAYWRIGHT_AVAILABLE = False

FREEPIK_API_KEY = os.environ.get('FREEPIK_API_KEY', '')
FREEPIK_API_BASE = "https://api.freepik.com/v1"
FREEPIK_COOKIES = os.environ.get('FREEPIK_COOKIES', '')

# Browser instance cache
browser_instance = None


def extract_resource_id(url: str) -> Optional[str]:
    """Extract resource ID from Freepik URL"""
    match = re.search(r'_(\d+)\.htm', url)
    return match.group(1) if match else None


def parse_cookie_string(cookie_str: str) -> List[Dict[str, str]]:
    """Parse cookie string into list of cookie dicts"""
    cookies = []
    for c in cookie_str.split("; "):
        if "=" in c:
            eq_idx = c.index("=")
            cookies.append({
                "name": c[:eq_idx],
                "value": c[eq_idx + 1:],
                "domain": ".freepik.com",
                "path": "/"
            })
    return cookies


async def get_browser():
    """Get or create browser instance"""
    global browser_instance
    
    if PYPPETEER_AVAILABLE:
        if browser_instance and browser_instance.process:
            return browser_instance
        browser_instance = await pyppeteer_launch(
            headless=True,
            args=[
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu',
                '--single-process',
            ]
        )
        return browser_instance
    elif PLAYWRIGHT_AVAILABLE:
        # For Playwright, we return None and handle differently
        return None
    else:
        raise Exception("No browser automation library available")


async def extract_asset_info(url: str) -> Dict[str, Any]:
    """
    Extract asset info from Freepik API
    Returns: { title, thumbnailUrl, isPremium, resourceId, formats, originalUrl }
    """
    if not FREEPIK_API_KEY:
        raise Exception("Freepik API key is not configured")
    
    if "freepik.com" not in url:
        raise Exception("Please provide a valid Freepik URL")
    
    resource_id = extract_resource_id(url)
    if not resource_id:
        raise Exception("Could not extract resource ID from this URL")
    
    async with aiohttp.ClientSession() as session:
        async with session.get(
            f"{FREEPIK_API_BASE}/resources/{resource_id}",
            headers={"x-freepik-api-key": FREEPIK_API_KEY}
        ) as resp:
            if resp.status != 200:
                raise Exception(f"Could not fetch asset details (status {resp.status})")
            
            detail_data = await resp.json()
    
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


async def download_asset(resource_id: str, original_url: str) -> Dict[str, Any]:
    """
    Download asset - tries API first, then Puppeteer fallback
    Returns: { buffer, filename }
    """
    logger.info(f"[FREEPIK-DL] download_asset called: resource_id={resource_id}")
    
    # Try API download first (if API key is set)
    if FREEPIK_API_KEY:
        logger.info(f"[FREEPIK-DL] Trying API download...")
        try:
            async with aiohttp.ClientSession() as session:
                async with session.get(
                    f"{FREEPIK_API_BASE}/resources/{resource_id}/download",
                    headers={"x-freepik-api-key": FREEPIK_API_KEY}
                ) as resp:
                    logger.info(f"[FREEPIK-DL] API response: {resp.status}")
                    if resp.status == 200:
                        download_data = await resp.json()
                        file_url = download_data.get("data", {}).get("url")
                        filename = download_data.get("data", {}).get("filename") or f"freepik_{resource_id}.zip"
                        
                        if file_url:
                            logger.info(f"[FREEPIK-DL] Got file URL from API, downloading...")
                            async with session.get(file_url) as file_resp:
                                if file_resp.status == 200:
                                    buffer = await file_resp.read()
                                    logger.info(f"[FREEPIK-DL] Downloaded {len(buffer)} bytes via API")
                                    return {"buffer": buffer, "filename": filename}
                    else:
                        logger.info(f"[FREEPIK-DL] API returned {resp.status}, will try Puppeteer")
        except Exception as e:
            logger.info(f"[FREEPIK-DL] API error: {e}")
    else:
        logger.info("[FREEPIK-DL] No API key, skipping API download")
    
    logger.info("[FREEPIK-DL] Trying Puppeteer fallback...")
    
    # Fallback to Puppeteer
    puppeteer_result = await download_with_puppeteer(original_url)
    if puppeteer_result:
        return puppeteer_result
    
    raise Exception("Could not download this asset. API and Puppeteer both failed.")


async def download_preview_image(image_url: str, title: str) -> Dict[str, Any]:
    """Download preview image"""
    async with aiohttp.ClientSession() as session:
        async with session.get(image_url) as resp:
            if resp.status != 200:
                raise Exception("Failed to fetch the preview image")
            
            buffer = await resp.read()
    
    ext = image_url.split(".")[-1].split("?")[0] if "." in image_url else "jpg"
    safe_title = re.sub(r'[^a-zA-Z0-9_-]', '_', title)[:80]
    filename = f"{safe_title}_preview.{ext}"
    
    return {"buffer": buffer, "filename": filename}


async def download_with_puppeteer(asset_url: str) -> Optional[Dict[str, Any]]:
    """
    Download using Puppeteer/Playwright with CDP interception
    Exact port of the TypeScript version
    """
    logger.info(f"[FREEPIK-DL] download_with_puppeteer called with URL: {asset_url[:60]}...")
    logger.info(f"[FREEPIK-DL] FREEPIK_COOKIES set: {bool(FREEPIK_COOKIES)}, length: {len(FREEPIK_COOKIES)}")
    
    if not FREEPIK_COOKIES:
        logger.info("[FREEPIK-DL] No FREEPIK_COOKIES set, cannot use browser download")
        return None
    
    cookies = parse_cookie_string(FREEPIK_COOKIES)
    logger.info(f"[FREEPIK-DL] Parsed {len(cookies)} cookies")
    
    if PLAYWRIGHT_AVAILABLE:
        logger.info("[FREEPIK-DL] Using Playwright")
        return await _download_with_playwright(asset_url, cookies)
    elif PYPPETEER_AVAILABLE:
        logger.info("[FREEPIK-DL] Using Pyppeteer")
        return await _download_with_pyppeteer(asset_url, cookies)
    else:
        logger.info("[FREEPIK-DL] No browser automation available")
        return None


async def _download_with_playwright(asset_url: str, cookies: List[Dict]) -> Optional[Dict[str, Any]]:
    """Playwright implementation of browser download"""
    logger.info(f"[FREEPIK-DL] _download_with_playwright starting...")
    
    async with async_playwright() as p:
        logger.info("[FREEPIK-DL] Launching browser...")
        browser = await p.chromium.launch(
            headless=True,
            args=[
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu',
            ]
        )
        logger.info("[FREEPIK-DL] Browser launched")
        
        context = await browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        )
        
        # Add cookies
        logger.info(f"[FREEPIK-DL] Adding {len(cookies)} cookies")
        await context.add_cookies(cookies)
        
        page = await context.new_page()
        
        try:
            # Navigate to asset page
            logger.info(f"[FREEPIK-DL] Navigating to {asset_url[:60]}...")
            await page.goto(asset_url, wait_until="networkidle", timeout=30000)
            logger.info("[FREEPIK-DL] Page loaded")
            
            # Wait for download button
            download_selectors = [
                'a[data-cy="download-button"]',
                'button[data-cy="download-button"]',
                'button[data-cy="download-svg-button"]',
                'button[data-cy="wrapper-download-free"] button',
            ]
            
            btn = None
            for selector in download_selectors:
                try:
                    logger.info(f"[FREEPIK-DL] Trying selector: {selector}")
                    await page.wait_for_selector(selector, timeout=5000)
                    btn = page.locator(selector).first
                    if await btn.count() > 0:
                        logger.info(f"[FREEPIK-DL] Found button with selector: {selector}")
                        break
                except Exception as e:
                    logger.info(f"[FREEPIK-DL] Selector {selector} failed: {e}")
                    continue
            
            if not btn or await btn.count() == 0:
                logger.info("[FREEPIK-DL] Could not find download button")
                await browser.close()
                return None
            
            # Check if it's an <a> tag with href
            tag_name = await btn.evaluate("el => el.tagName")
            href = await btn.get_attribute("href")
            
            if tag_name == "A" and href:
                # Direct download link
                async with aiohttp.ClientSession() as session:
                    async with session.get(href) as resp:
                        if resp.status == 200:
                            buffer = await resp.read()
                            filename = href.split("/")[-1].split("?")[0] or "download.zip"
                            await browser.close()
                            return {"buffer": buffer, "filename": filename}
            
            # Use CDP to intercept download URL
            cdp = await context.new_cdp_session(page)
            
            captured_url = None
            captured_filename = "download.zip"
            
            # Enable Fetch interception
            await cdp.send("Fetch.enable", {
                "patterns": [{"urlPattern": "*downloadscdn*", "requestStage": "Response"}]
            })
            
            download_event = asyncio.Event()
            
            def handle_fetch(params):
                nonlocal captured_url, captured_filename
                captured_url = params.get("request", {}).get("url", "")
                
                # Get filename from headers
                headers = params.get("responseHeaders", [])
                for h in headers:
                    if h.get("name", "").lower() == "content-disposition":
                        match = re.search(r'filename="?([^";\n]+)"?', h.get("value", ""))
                        if match:
                            captured_filename = match.group(1)
                
                # Continue the request
                asyncio.create_task(cdp.send("Fetch.continueRequest", {"requestId": params["requestId"]}))
                download_event.set()
            
            cdp.on("Fetch.requestPaused", handle_fetch)
            
            # Click the download button
            await btn.click()
            
            # Wait for download interception (max 20 seconds)
            try:
                await asyncio.wait_for(download_event.wait(), timeout=20)
            except asyncio.TimeoutError:
                pass
            
            await browser.close()
            
            if captured_url:
                # Fetch the actual file
                async with aiohttp.ClientSession() as session:
                    async with session.get(captured_url) as resp:
                        if resp.status == 200:
                            buffer = await resp.read()
                            return {"buffer": buffer, "filename": captured_filename}
            
            return None
            
        except Exception as e:
            logger.error(f"Playwright download error: {e}")
            await browser.close()
            return None


async def _download_with_pyppeteer(asset_url: str, cookies: List[Dict]) -> Optional[Dict[str, Any]]:
    """Pyppeteer implementation of browser download"""
    browser = await get_browser()
    page = await browser.newPage()
    
    try:
        await page.setUserAgent(
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        )
        
        # Set cookies
        await page.setCookie(*cookies)
        
        # Navigate to asset page
        await page.goto(asset_url, {"waitUntil": "networkidle2", "timeout": 30000})
        
        # Wait for download button
        try:
            await page.waitForSelector(
                'a[data-cy="download-button"], button[data-cy="download-button"], button[data-cy="download-svg-button"], button[data-cy="wrapper-download-free"] button',
                {"timeout": 15000}
            )
        except:
            pass
        
        # Check if there's a direct download link
        download_data = await page.evaluate('''() => {
            const dlLink = document.querySelector('a[data-cy="download-button"]');
            if (dlLink && dlLink.tagName === "A" && dlLink.getAttribute("href")) {
                return { type: "link", url: dlLink.getAttribute("href") || "" };
            }
            return { type: "click", url: "" };
        }''')
        
        if download_data["type"] == "link" and download_data["url"]:
            async with aiohttp.ClientSession() as session:
                async with session.get(download_data["url"]) as resp:
                    if resp.status == 200:
                        buffer = await resp.read()
                        filename = download_data["url"].split("/")[-1].split("?")[0] or "download.zip"
                        return {"buffer": buffer, "filename": filename}
        
        # Use CDP to intercept download
        client = await page.target.createCDPSession()
        
        await client.send("Fetch.enable", {
            "patterns": [{"urlPattern": "*downloadscdn*", "requestStage": "Response"}]
        })
        
        captured_url = None
        captured_filename = "download.zip"
        download_event = asyncio.Event()
        
        async def handle_fetch(event):
            nonlocal captured_url, captured_filename
            captured_url = event.get("request", {}).get("url", "")
            
            headers = event.get("responseHeaders", [])
            for h in headers:
                if h.get("name", "").lower() == "content-disposition":
                    match = re.search(r'filename="?([^";\n]+)"?', h.get("value", ""))
                    if match:
                        captured_filename = match.group(1)
            
            try:
                await client.send("Fetch.continueRequest", {"requestId": event["requestId"]})
            except:
                pass
            
            download_event.set()
        
        client.on("Fetch.requestPaused", lambda e: asyncio.create_task(handle_fetch(e)))
        
        # Click download button
        btn = await page.querySelector(
            'a[data-cy="download-button"], button[data-cy="download-button"], button[data-cy="download-svg-button"]'
        )
        
        if btn:
            await btn.click()
        else:
            # Try wrapper button flow
            pre_btn = await page.querySelector('button[data-cy="wrapper-download-free"] button')
            if pre_btn:
                await pre_btn.click()
                await asyncio.sleep(2)
                main_btn = await page.querySelector(
                    'a[data-cy="download-button"], button[data-cy="download-button"]'
                )
                if main_btn:
                    await main_btn.click()
        
        # Wait for download interception
        try:
            await asyncio.wait_for(download_event.wait(), timeout=20)
        except asyncio.TimeoutError:
            pass
        
        if captured_url:
            async with aiohttp.ClientSession() as session:
                async with session.get(captured_url) as resp:
                    if resp.status == 200:
                        buffer = await resp.read()
                        return {"buffer": buffer, "filename": captured_filename}
        
        return None
        
    except Exception as e:
        logger.error(f"Pyppeteer download error: {e}")
        return None
    finally:
        await page.close()


# Function to set cookies from database instead of env var
def set_cookies_from_string(cookie_string: str):
    """Set cookies from a string (for use with database-stored cookies)"""
    global FREEPIK_COOKIES
    FREEPIK_COOKIES = cookie_string


def set_api_key(api_key: str):
    """Set API key programmatically"""
    global FREEPIK_API_KEY
    FREEPIK_API_KEY = api_key
