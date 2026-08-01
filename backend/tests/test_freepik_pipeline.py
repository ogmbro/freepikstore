"""Tests for the Freepik auto-list-after-/add pipeline."""
import os
import pytest
import requests
from pymongo import MongoClient

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://credential-delivery.preview.emergentagent.com").rstrip("/")
MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "test_database")


@pytest.fixture(scope="module")
def db():
    # Read backend .env
    env = {}
    with open("/app/backend/.env") as f:
        for line in f:
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.strip().split("=", 1)
                env[k] = v.strip('"').strip("'")
    client = MongoClient(env.get("MONGO_URL", MONGO_URL))
    return client[env.get("DB_NAME", DB_NAME)]


@pytest.fixture
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def _extract_products(data):
    if isinstance(data, dict) and "products" in data:
        return data["products"]
    return data


def _find_freepik(data):
    products = _extract_products(data)
    for p in products:
        if isinstance(p, dict) and p.get("id") == "freepik-main":
            return p
    return None


def test_freepik_logo_image_loads(session):
    r = session.get(f"{BASE_URL}/images/freepik-logo.png")
    assert r.status_code == 200
    assert "image" in r.headers.get("content-type", "").lower()
    assert len(r.content) > 100


def test_freepik_in_store_products(session):
    r = session.get(f"{BASE_URL}/api/store/products")
    assert r.status_code == 200
    data = r.json()
    products = _extract_products(data)
    assert isinstance(products, list)
    fp = _find_freepik(data)
    assert fp is not None, f"freepik-main not in products list. Got ids: {[p.get('id') for p in products]}"
    assert fp.get("name") == "Freepik"
    assert fp.get("product_type") == "folder"
    img = fp.get("image_url") or fp.get("image") or ""
    assert "freepik-logo" in img, f"unexpected image field: {img}"
    assert "stock_count" in fp
    print(f"Freepik product: id={fp.get('id')} stock_count={fp.get('stock_count')} image={img}")


def test_freepik_in_featured_products(session):
    r = session.get(f"{BASE_URL}/api/store/featured-products")
    assert r.status_code == 200
    products = r.json()
    fp = _find_freepik(products)
    assert fp is not None, "freepik-main missing from featured products"


def test_freepik_folder_detail(session):
    r = session.get(f"{BASE_URL}/api/store/product-folders/freepik-main")
    assert r.status_code == 200
    data = r.json()
    # It could be {folder, items} or the folder directly with items key
    print(f"Folder detail keys: {list(data.keys())}")
    assert "items" in data or "stock_items" in data or "products" in data
    items_key = "items" if "items" in data else ("stock_items" if "stock_items" in data else "products")
    items = data.get(items_key, [])
    assert isinstance(items, list)
    # Items may be empty if no bot-add yet
    if items:
        it = items[0]
        # verify credits/plan/price fields exist somewhere
        assert any(k in it for k in ["credits", "plan", "price"]), f"item missing credits/plan/price: {it}"


def test_bot_add_pipeline_increases_stock_count(session, db):
    """Simulate a bot /add — insert into db.stock and verify freepik-main stock_count increases."""
    # Get baseline
    r = session.get(f"{BASE_URL}/api/store/products")
    fp_before = _find_freepik(r.json())
    assert fp_before is not None
    base_count = fp_before.get("stock_count", 0)

    # Insert a test stock item
    test_doc = {
        "sold": False,
        "plan": "Premium",
        "credits": 500000,
        "cookie": "test-cookie-freepik-pipeline",
        "_test_marker": "freepik_pipeline_test",
    }
    result = db.stock.insert_one(test_doc)
    inserted_id = result.inserted_id

    try:
        r = session.get(f"{BASE_URL}/api/store/products")
        fp_after = _find_freepik(r.json())
        assert fp_after is not None, "Freepik disappeared after bot-add"
        new_count = fp_after.get("stock_count", 0)
        print(f"stock_count before={base_count} after={new_count}")
        assert new_count >= base_count + 1, f"stock_count did not increase (before={base_count}, after={new_count})"
    finally:
        db.stock.delete_one({"_id": inserted_id})


def test_freepik_folder_detail_after_bot_add(session, db):
    """After bot /add, folder detail should include the item with credits/plan."""
    test_doc = {
        "sold": False,
        "plan": "Premium",
        "credits": 500000,
        "cookie": "test-cookie-detail-check",
        "_test_marker": "freepik_pipeline_test",
    }
    result = db.stock.insert_one(test_doc)
    inserted_id = result.inserted_id
    try:
        r = session.get(f"{BASE_URL}/api/store/product-folders/freepik-main")
        assert r.status_code == 200
        data = r.json()
        items_key = "items" if "items" in data else ("stock_items" if "stock_items" in data else "products")
        items = data.get(items_key, [])
        print(f"Items count in freepik-main after bot-add: {len(items)}")
        # Look for at least one with Premium plan
        premium_items = [i for i in items if i.get("plan") == "Premium"]
        assert len(premium_items) >= 1, f"No Premium items found in folder detail. Items: {items[:3]}"
    finally:
        db.stock.delete_one({"_id": inserted_id})


def test_login_and_purchase_freepik_no_500(session, db):
    """Login as test user and attempt checkout of a Freepik item — should not 500."""
    # Login
    r = session.post(f"{BASE_URL}/api/store/auth/login", json={
        "email": "test@aibazaar.com",
        "password": "Test@1234",
    })
    assert r.status_code == 200, f"login failed: {r.status_code} {r.text[:200]}"
    login_data = r.json()
    user_id = login_data.get("user", {}).get("id") or login_data.get("id")
    token = login_data.get("token") or login_data.get("access_token")
    if token:
        session.headers.update({"Authorization": f"Bearer {token}"})

    # Seed one freepik item
    test_doc = {
        "sold": False,
        "plan": "Premium",
        "credits": 500000,
        "cookie": "purchase-test-cookie",
        "price": 10,
        "_test_marker": "freepik_pipeline_test",
    }
    result = db.stock.insert_one(test_doc)
    inserted_id = result.inserted_id
    try:
        # Try a checkout — endpoint name may vary; try common ones
        checkout_payloads = [
            ("/api/store/checkout", {"user_id": user_id, "items": [{"product_id": "freepik-main", "plan": "Premium", "quantity": 1}]}),
            ("/api/store/purchase", {"user_id": user_id, "product_id": "freepik-main", "plan": "Premium"}),
        ]
        for path, payload in checkout_payloads:
            rr = session.post(f"{BASE_URL}{path}", json=payload)
            print(f"Checkout {path}: status={rr.status_code} body={rr.text[:200]}")
            # Must not 500 (400/404/402 acceptable — 500 is the reported bug)
            assert rr.status_code != 500, f"{path} returned 500: {rr.text[:300]}"
    finally:
        db.stock.delete_one({"_id": inserted_id})
        # Cleanup: unmark any purchase artifacts
        db.stock.delete_many({"_test_marker": "freepik_pipeline_test"})
