/**
 * Freepik Downloader using Puppeteer + Stealth
 * This script downloads premium assets from Freepik using browser automation
 */

const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
const fs = require('fs');
const path = require('path');

puppeteer.use(StealthPlugin());

// Try multiple possible chrome paths
const CHROME_PATHS = [
    '/pw-browsers/chromium_headless_shell-1208/chrome-linux/headless_shell',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium'
];

function findChrome() {
    for (const chromePath of CHROME_PATHS) {
        if (fs.existsSync(chromePath)) {
            console.log(`[PUPPETEER] Found Chrome at: ${chromePath}`);
            return chromePath;
        }
    }
    return null;
}

async function downloadAsset(options) {
    const {
        url,
        resourceId,
        cookies,
        proxy,
        format = 'jpg'
    } = options;

    let browser;
    let downloadUrl = null;
    let downloadFilename = null;

    try {
        console.log(`[PUPPETEER] Starting download for resource ${resourceId}`);

        const launchArgs = [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-gpu',
        ];

        // Proxy is optional - stealth plugin often works without it
        if (proxy) {
            let proxyServer;
            if (proxy.startsWith('http')) {
                const proxyUrl = new URL(proxy);
                proxyServer = `${proxyUrl.protocol}//${proxyUrl.host}`;
            } else {
                const parts = proxy.split(':');
                if (parts.length >= 2) {
                    proxyServer = `http://${parts[0]}:${parts[1]}`;
                }
            }
            if (proxyServer) {
                launchArgs.push(`--proxy-server=${proxyServer}`);
                console.log(`[PUPPETEER] Using proxy: ${proxyServer}`);
            }
        } else {
            console.log(`[PUPPETEER] Running without proxy (stealth mode)`);
        }

        browser = await puppeteer.launch({
            headless: 'new',
            executablePath: findChrome(),
            args: launchArgs
        });

        const page = await browser.newPage();

        // Set proxy authentication if needed
        if (proxy) {
            let username, password;
            if (proxy.startsWith('http')) {
                const proxyUrl = new URL(proxy);
                username = proxyUrl.username;
                password = proxyUrl.password;
            } else {
                const parts = proxy.split(':');
                if (parts.length === 4) {
                    username = parts[2];
                    password = parts[3];
                }
            }
            if (username && password) {
                await page.authenticate({ username, password });
                console.log(`[PUPPETEER] Proxy auth configured`);
            }
        }

        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');

        // Set cookies
        if (cookies && typeof cookies === 'object') {
            const cookieArray = Object.entries(cookies).map(([name, value]) => ({
                name,
                value,
                domain: '.freepik.com',
                path: '/'
            }));
            await page.setCookie(...cookieArray);
            console.log(`[PUPPETEER] Set ${cookieArray.length} cookies`);
        }

        // Set up request interception to capture download URL
        await page.setRequestInterception(true);
        page.on('request', request => {
            const reqUrl = request.url();
            // Capture the actual CDN download URL
            if (reqUrl.includes('downloadscdn') && reqUrl.includes('token=')) {
                console.log(`[PUPPETEER] Captured CDN URL: ${reqUrl.substring(0, 100)}...`);
                downloadUrl = reqUrl;
                // Extract filename from URL
                const filenameMatch = reqUrl.match(/filename=([^&]+)/);
                if (filenameMatch) {
                    downloadFilename = decodeURIComponent(filenameMatch[1]);
                }
            }
            request.continue();
        });

        console.log(`[PUPPETEER] Navigating to ${url}`);
        await page.goto(url, {
            waitUntil: 'networkidle2',
            timeout: 60000
        });

        const title = await page.title();
        console.log(`[PUPPETEER] Page title: ${title}`);

        if (title.includes('Access denied')) {
            throw new Error('Access denied - IP blocked by Freepik');
        }

        // Check if user is logged in by looking for "Sign in" text
        const isLoggedIn = await page.evaluate(() => {
            const bodyText = document.body.innerText;
            const hasSignInButton = bodyText.includes('Sign in') && bodyText.includes('Get started for free');
            return !hasSignInButton;
        });

        if (!isLoggedIn) {
            console.log(`[PUPPETEER] User not logged in - cookies may be invalid or expired`);
            throw new Error('Cookies invalid or expired - please update Freepik cookies in admin panel');
        }

        // Wait for and click download button
        console.log(`[PUPPETEER] Looking for download button...`);
        
        // Try multiple selectors for download button
        let downloadBtn = null;
        
        // First try data-cy selector
        try {
            downloadBtn = await page.waitForSelector('[data-cy="download-button"]', { timeout: 5000 });
        } catch (e) {
            console.log('[PUPPETEER] data-cy selector not found, trying alternatives...');
        }
        
        // Try other selectors
        if (!downloadBtn) {
            const altSelectors = [
                'button[data-testid="download-button"]',
                'a[download]',
                '[class*="download-button"]',
                'button[class*="download"]'
            ];
            
            for (const selector of altSelectors) {
                try {
                    downloadBtn = await page.$(selector);
                    if (downloadBtn) {
                        console.log(`[PUPPETEER] Found download button with selector: ${selector}`);
                        break;
                    }
                } catch (e) {
                    continue;
                }
            }
        }
        
        // Last resort: find button by text content
        if (!downloadBtn) {
            downloadBtn = await page.evaluateHandle(() => {
                const buttons = Array.from(document.querySelectorAll('button, a'));
                return buttons.find(b => b.textContent.toLowerCase().includes('download') && !b.textContent.toLowerCase().includes('app'));
            });
            if (downloadBtn && await downloadBtn.evaluate(el => el !== null)) {
                console.log('[PUPPETEER] Found download button by text content');
            } else {
                downloadBtn = null;
            }
        }
        
        if (!downloadBtn) {
            // Log page state for debugging
            const pageState = await page.evaluate(() => {
                return Array.from(document.querySelectorAll('button')).map(b => b.textContent.trim().substring(0,30)).slice(0,10);
            });
            console.log(`[PUPPETEER] Buttons on page: ${JSON.stringify(pageState)}`);
            throw new Error('Download button not found - page structure may have changed');
        }

        const btn = downloadBtn;
        if (!btn) {
            throw new Error('Download button element is null');
        }

        // Check if it's an anchor with href or a button
        const href = await page.evaluate(el => el.getAttribute('href'), btn);
        if (href && href.includes('downloadscdn')) {
            console.log(`[PUPPETEER] Direct download link found`);
            downloadUrl = href;
        } else {
            console.log(`[PUPPETEER] Clicking download button...`);
            await btn.click();

            // Wait for download URL to be intercepted
            let waited = 0;
            while (!downloadUrl && waited < 15000) {
                await new Promise(resolve => setTimeout(resolve, 500));
                waited += 500;
            }
        }

        if (!downloadUrl) {
            throw new Error('Failed to capture download URL');
        }

        console.log(`[PUPPETEER] Download URL captured successfully`);

        // Generate filename if not captured
        if (!downloadFilename) {
            downloadFilename = `freepik_${resourceId}.${format}`;
        }

        return {
            success: true,
            downloadUrl,
            filename: downloadFilename
        };

    } catch (error) {
        console.error(`[PUPPETEER] Error: ${error.message}`);
        return {
            success: false,
            error: error.message
        };
    } finally {
        if (browser) {
            await browser.close();
        }
    }
}

// CLI interface
if (require.main === module) {
    const args = process.argv.slice(2);
    
    if (args.length < 1) {
        console.log('Usage: node freepik_puppeteer.js <json_options>');
        console.log('Options JSON: { url, resourceId, cookies, proxy, format }');
        process.exit(1);
    }

    try {
        const options = JSON.parse(args[0]);
        downloadAsset(options).then(result => {
            console.log(JSON.stringify(result));
            process.exit(result.success ? 0 : 1);
        });
    } catch (e) {
        console.error('Invalid JSON options:', e.message);
        process.exit(1);
    }
}

module.exports = { downloadAsset };
