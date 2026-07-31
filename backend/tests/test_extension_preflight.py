"""Pre-flight tests for extension cookie-injection flow on empty DB."""
import os
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://credential-delivery.preview.emergentagent.com").rstrip("/")

EMAIL = "test@aibazaar.com"
PASSWORD = "Test@1234"
EXPECTED_USER_ID = "7ce5d35a160609d8126032b8"


def test_store_login_returns_user_with_balance():
    r = requests.post(f"{BASE_URL}/api/store/auth/login", json={"email": EMAIL, "password": PASSWORD}, timeout=30)
    assert r.status_code == 200, f"login failed: {r.status_code} {r.text}"
    data = r.json()
    user = data.get("user") or data
    assert user.get("id") == EXPECTED_USER_ID, f"user id mismatch: got {user.get('id')}"
    assert float(user.get("balance", 0)) == 5000, f"balance mismatch: {user.get('balance')}"


def test_store_products_returns_array():
    r = requests.get(f"{BASE_URL}/api/store/products", timeout=30)
    assert r.status_code == 200, f"products endpoint failed: {r.status_code} {r.text[:300]}"
    data = r.json()
    # Accept both list or {products:[...]} shape
    products = data if isinstance(data, list) else data.get("products", data)
    assert isinstance(products, list), f"expected list, got {type(products)}"


def test_user_purchases_empty_returns_200():
    r = requests.get(f"{BASE_URL}/api/store/user/{EXPECTED_USER_ID}/purchases", timeout=30)
    assert r.status_code == 200, f"purchases endpoint failed: {r.status_code} {r.text[:300]}"
    data = r.json()
    purchases = data.get("purchases", data) if isinstance(data, dict) else data
    assert isinstance(purchases, list), f"expected list, got {purchases}"
    assert purchases == [], f"expected empty, got {purchases}"


def test_user_purchase_by_fake_id_returns_404_not_500():
    fake_id = "000000000000000000000000"
    r = requests.get(f"{BASE_URL}/api/store/user/{EXPECTED_USER_ID}/purchases/{fake_id}", timeout=30)
    assert r.status_code != 500, f"endpoint 500'd: {r.text[:300]}"
    assert r.status_code == 404, f"expected 404, got {r.status_code}: {r.text[:300]}"


def test_extension_zip_downloadable():
    r = requests.get(f"{BASE_URL}/extension/ai-bazaar-extension.zip", timeout=60)
    assert r.status_code == 200, f"zip download failed: {r.status_code}"
    ctype = r.headers.get("content-type", "")
    assert "zip" in ctype.lower() or "octet-stream" in ctype.lower(), f"bad content-type: {ctype}"
    assert len(r.content) > 30 * 1024, f"zip too small: {len(r.content)} bytes"
