"""Tests for extension bug fixes: login, freepik image, extension zip."""
import os
import re
import requests
import pytest

def _load_backend_url():
    url = os.environ.get("REACT_APP_BACKEND_URL")
    if not url:
        env_path = "/app/frontend/.env"
        if os.path.exists(env_path):
            for line in open(env_path):
                if line.startswith("REACT_APP_BACKEND_URL="):
                    url = line.split("=", 1)[1].strip()
                    break
    return (url or "").rstrip("/")

BASE_URL = _load_backend_url()

TEST_EMAIL = "test@aibazaar.com"
TEST_PASS = "Test@1234"


# ---- Login ----
class TestStoreLogin:
    def test_login_success(self):
        r = requests.post(f"{BASE_URL}/api/store/auth/login",
                          json={"email": TEST_EMAIL, "password": TEST_PASS}, timeout=15)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data.get("success") is True
        assert "user" in data
        user = data["user"]
        assert user.get("email") == TEST_EMAIL
        assert "balance" in user
        # balance should be reset to 5000
        assert float(user["balance"]) == 5000.0, f"Balance is {user.get('balance')}"

    def test_login_wrong_password_returns_detail(self):
        r = requests.post(f"{BASE_URL}/api/store/auth/login",
                          json={"email": TEST_EMAIL, "password": "wrong"}, timeout=15)
        assert r.status_code in (400, 401, 403)
        # ensure a detail field for extension error visibility
        body = r.json()
        assert "detail" in body or "message" in body


# ---- Freepik logo asset ----
class TestFreepikLogoAsset:
    def test_logo_reachable(self):
        r = requests.get(f"{BASE_URL}/images/freepik-logo.png", timeout=15)
        assert r.status_code == 200
        assert r.headers.get("content-type", "").startswith("image/")
        assert len(r.content) > 500


# ---- Store products ----
class TestStoreProducts:
    def test_products_includes_freepik_with_image_field(self):
        r = requests.get(f"{BASE_URL}/api/store/products", timeout=20)
        assert r.status_code == 200
        data = r.json()
        products = data.get("products", [])
        assert len(products) > 0
        freepik = next((p for p in products if p.get("id") == "freepik-main"), None)
        assert freepik is not None, "freepik-main product not found"
        # Field name is 'image', not 'image_url'
        assert "image" in freepik, f"freepik product missing 'image' field: keys={list(freepik.keys())}"
        img = freepik.get("image") or ""
        assert img == "/images/freepik-logo.png", f"Unexpected image value: {img}"

    def test_freepik_image_resolves_via_base_url(self):
        r = requests.get(f"{BASE_URL}/api/store/products", timeout=20)
        freepik = next((p for p in r.json().get("products", []) if p.get("id") == "freepik-main"), None)
        assert freepik is not None
        img = freepik["image"]
        # simulate extension resolver
        resolved = img if re.match(r"^https?:", img) else f"{BASE_URL}{'' if img.startswith('/') else '/'}{img}"
        got = requests.get(resolved, timeout=15)
        assert got.status_code == 200
        assert got.headers.get("content-type", "").startswith("image/")


# ---- Extension source & zip ----
class TestExtensionArtifacts:
    def test_popup_js_image_resolver(self):
        path = "/app/extension/popup.js"
        with open(path) as f:
            src = f.read()
        # Confirm fixed resolver exists
        assert "/^https?:/i.test(img)" in src, "Fixed image resolver missing in popup.js"
        assert "${state.apiUrl}${img.startsWith('/') ? '' : '/'}${img}" in src

    def test_popup_js_api_network_error_handling(self):
        with open("/app/extension/popup.js") as f:
            src = f.read()
        assert "Network error contacting" in src, "api() missing network error handling"
        assert "detail" in src, "api() should surface response.detail"

    def test_extension_zip_size_and_manifest(self):
        zip_path = "/app/frontend/public/extension/ai-bazaar-extension.zip"
        assert os.path.exists(zip_path)
        size = os.path.getsize(zip_path)
        assert size > 37 * 1024, f"zip too small: {size}"
        # sanity: zip is served via frontend static
        # check manifest has preview host permission
        with open("/app/extension/manifest.json") as f:
            manifest = f.read()
        assert "credential-delivery.preview.emergentagent.com" in manifest
