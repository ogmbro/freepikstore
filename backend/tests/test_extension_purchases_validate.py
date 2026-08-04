"""
Backend tests for extension purchases contract:
- GET /api/store/user/{uid}/purchases: display_name, folder_name, has_credentials
- POST /api/store/user/{uid}/purchases/{pid}/validate: valid/credits/plan/status/next_billing/email/error/checked_at + DB persistence
- Base64 vs plain-text cookie decoding in validate
- POST /api/store/checkout: {success:true, new_balance:...}
- E2E: insert stock, checkout, purchases, validate; cleanup after.
"""
import os
import base64
import uuid
import pytest
import requests
from datetime import datetime, timezone
from pymongo import MongoClient

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    BASE_URL = "https://credential-delivery.preview.emergentagent.com"

USER_ID = "7ce5d35a160609d8126032b8"
FOLDER_ID = "freepik-main"

MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "ai_cookies_store")

# Sample plain-text Netscape cookie for a fake Freepik account. This should
# fail live validation (no real GR_TOKEN) but must be *accepted for parsing*
# and reach the network step. We include GR_TOKEN so validation gets past
# early parse errors.
NETSCAPE_COOKIE = (
    "# Netscape HTTP Cookie File\n"
    ".magnific.com\tTRUE\t/\tTRUE\t9999999999\tGR_TOKEN\tfaketoken_for_test\n"
    ".magnific.com\tTRUE\t/\tTRUE\t9999999999\tGR_REFRESH\tfake_refresh_for_test\n"
)

client = MongoClient(MONGO_URL)
mdb = client[DB_NAME]


@pytest.fixture(scope="module")
def api():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def created_ids():
    """Track and cleanup test-inserted docs."""
    ids = {"stock": [], "purchases": [], "orders": []}
    yield ids
    if ids["stock"]:
        mdb.stock.delete_many({"id": {"$in": ids["stock"]}})
    if ids["purchases"]:
        mdb.store_purchases.delete_many({"id": {"$in": ids["purchases"]}})
    if ids["orders"]:
        mdb.store_orders.delete_many({"id": {"$in": ids["orders"]}})


# ---------------- display_name / folder_name tests ----------------

class TestPurchasesListContract:
    def test_purchases_endpoint_returns_shape(self, api):
        r = api.get(f"{BASE_URL}/api/store/user/{USER_ID}/purchases")
        assert r.status_code == 200, r.text
        data = r.json()
        assert "purchases" in data and isinstance(data["purchases"], list)

    def test_display_name_and_folder_name_present_on_all_items(self, api):
        """Every purchase must expose display_name and folder_name keys."""
        r = api.get(f"{BASE_URL}/api/store/user/{USER_ID}/purchases")
        data = r.json()
        for p in data["purchases"]:
            assert "display_name" in p, f"missing display_name in {p}"
            assert "folder_name" in p, f"missing folder_name in {p}"
            # credentials must be stripped
            assert "credentials" not in p
            assert "has_credentials" in p or p.get("credentials") is None

    def test_display_name_matches_folder_plus_plan_for_seeded_freepik(
        self, api, created_ids
    ):
        """Insert a Freepik-shaped purchase directly and verify display_name == 'Freepik Premium+'."""
        pid = uuid.uuid4().hex
        doc = {
            "id": pid,
            "user_id": USER_ID,
            "order_id": "TEST_ORDER_" + pid[:8],
            "product_id": FOLDER_ID,          # folder id (new shape)
            "product_name": "Premium+",
            "plan": "Premium+",               # required by display_name logic
            "credentials": NETSCAPE_COOKIE,
            "price": 0,
            "status": "delivered",
            "delivery_type": "instant",
            "warranty_days": 30,
            "warranty_expires": (datetime.now(timezone.utc)).isoformat(),
            "purchased_at": datetime.now(timezone.utc).isoformat(),
        }
        mdb.store_purchases.insert_one(doc)
        created_ids["purchases"].append(pid)

        r = api.get(f"{BASE_URL}/api/store/user/{USER_ID}/purchases")
        purchases = r.json()["purchases"]
        seeded = next((p for p in purchases if p["id"] == pid), None)
        assert seeded is not None, "seeded purchase not returned"
        assert seeded["folder_name"] == "Freepik", seeded
        assert seeded["display_name"] == "Freepik Premium+", seeded


# ---------------- validate endpoint tests ----------------

class TestValidateEndpoint:
    def test_validate_returns_all_contract_fields_plain_cookie(
        self, api, created_ids
    ):
        pid = uuid.uuid4().hex
        mdb.store_purchases.insert_one({
            "id": pid, "user_id": USER_ID, "order_id": "TEST_VAL_" + pid[:8],
            "product_id": FOLDER_ID, "product_name": "Premium+", "plan": "Premium+",
            "credentials": NETSCAPE_COOKIE,  # plain-text netscape
            "price": 0, "status": "delivered",
            "purchased_at": datetime.now(timezone.utc).isoformat(),
        })
        created_ids["purchases"].append(pid)

        r = api.post(
            f"{BASE_URL}/api/store/user/{USER_ID}/purchases/{pid}/validate",
            timeout=60,
        )
        assert r.status_code == 200, r.text
        body = r.json()
        # Contract fields must all exist
        for key in ("valid", "credits", "plan", "status",
                    "next_billing", "email", "error", "checked_at"):
            assert key in body, f"missing field {key} in validate response: {body}"

        assert isinstance(body["valid"], bool)
        assert isinstance(body["credits"], int)
        # checked_at must be an ISO string
        datetime.fromisoformat(body["checked_at"].replace("Z", "+00:00"))

        # DB persistence: last_check* fields written
        saved = mdb.store_purchases.find_one({"id": pid})
        assert "last_check" in saved
        assert "last_check_valid" in saved
        assert "last_check_status" in saved
        assert "last_check_credits" in saved

    def test_validate_handles_base64_credentials(self, api, created_ids):
        """Legacy path: credentials stored base64. Endpoint must decode & not crash."""
        pid = uuid.uuid4().hex
        b64 = base64.b64encode(NETSCAPE_COOKIE.encode()).decode()
        mdb.store_purchases.insert_one({
            "id": pid, "user_id": USER_ID, "order_id": "TEST_B64_" + pid[:8],
            "product_id": FOLDER_ID, "product_name": "Premium+", "plan": "Premium+",
            "credentials": b64,
            "price": 0, "status": "delivered",
            "purchased_at": datetime.now(timezone.utc).isoformat(),
        })
        created_ids["purchases"].append(pid)

        r = api.post(
            f"{BASE_URL}/api/store/user/{USER_ID}/purchases/{pid}/validate",
            timeout=60,
        )
        assert r.status_code == 200, r.text
        body = r.json()
        # If b64 decode failed, we'd get 'Could not parse cookies'. Ensure we got past that.
        assert body.get("error") != "Could not parse cookies", (
            f"Base64 decode did not happen: {body}"
        )

    def test_validate_no_credentials_returns_valid_false(self, api, created_ids):
        pid = uuid.uuid4().hex
        mdb.store_purchases.insert_one({
            "id": pid, "user_id": USER_ID, "order_id": "TEST_EMPTY_" + pid[:8],
            "product_id": FOLDER_ID, "product_name": "Premium+", "plan": "Premium+",
            "credentials": "",
            "price": 0, "status": "delivered",
            "purchased_at": datetime.now(timezone.utc).isoformat(),
        })
        created_ids["purchases"].append(pid)

        r = api.post(
            f"{BASE_URL}/api/store/user/{USER_ID}/purchases/{pid}/validate",
        )
        assert r.status_code == 200
        body = r.json()
        assert body["valid"] is False
        assert body.get("error")


# ---------------- E2E checkout ----------------

class TestCheckoutE2E:
    def test_checkout_shape_and_deducts_balance(self, api, created_ids):
        # Insert a fake Freepik legacy stock item
        stock_id = uuid.uuid4().hex
        stock_doc = {
            "id": stock_id,
            "email": "TEST_e2e@example.com",
            "plan": "Premium+",
            "sold": False,
            "file_content": base64.b64encode(NETSCAPE_COOKIE.encode()).decode(),
            "credits": 100,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        mdb.stock.insert_one(stock_doc)
        created_ids["stock"].append(stock_id)

        # Enable skip_cookie_validation temporarily so checkout doesn't fail
        # on fake cookie. Save original setting.
        settings_doc = mdb.settings.find_one({}) or {}
        original_skip = settings_doc.get("skip_cookie_validation", False)
        mdb.settings.update_one({}, {"$set": {"skip_cookie_validation": True}}, upsert=True)

        try:
            # Get current balance
            u = api.get(f"{BASE_URL}/api/store/user/{USER_ID}").json()
            before_balance = u["balance"]
            price = 1  # cheap

            r = api.post(f"{BASE_URL}/api/store/checkout", json={
                "user_id": USER_ID,
                "items": [{"product_id": stock_id, "price": price, "quantity": 1}],
                "payment_method": "balance",
                "total": price,
                "folder_id": FOLDER_ID,
            }, timeout=60)
            assert r.status_code == 200, r.text
            body = r.json()
            assert body.get("success") is True, body
            assert "new_balance" in body
            assert body["new_balance"] == before_balance - price, (
                f"balance mismatch: before={before_balance}, after={body['new_balance']}"
            )

            order_id = body["order_id"]
            created_ids["orders"].append(order_id)

            # Fetch purchases to locate new one
            plist = api.get(f"{BASE_URL}/api/store/user/{USER_ID}/purchases").json()["purchases"]
            new_purchase = next(
                (p for p in plist if p.get("order_id") == order_id), None
            )
            assert new_purchase is not None, "new purchase not found in list"
            created_ids["purchases"].append(new_purchase["id"])

            # Report display_name shape (this exposes the folder-id vs stock-id issue)
            print("E2E new_purchase.product_id =", new_purchase.get("product_id"))
            print("E2E new_purchase.display_name =", new_purchase.get("display_name"))
            print("E2E new_purchase.folder_name =", new_purchase.get("folder_name"))

            # With folder_id + plan now persisted on the purchase doc, the display_name
            # MUST resolve to "Freepik Premium+" (folder name + plan) for legacy Freepik items.
            assert new_purchase.get("folder_id") == FOLDER_ID, new_purchase
            assert new_purchase.get("plan") == "Premium+", new_purchase
            assert new_purchase.get("folder_name") == "Freepik", new_purchase
            assert new_purchase.get("display_name") == "Freepik Premium+", new_purchase
        finally:
            # Restore setting
            mdb.settings.update_one(
                {}, {"$set": {"skip_cookie_validation": original_skip}}, upsert=True
            )
            # Refund the deducted balance to keep test idempotent
            mdb.store_users.update_one(
                {"id": USER_ID}, {"$set": {"balance": before_balance}}
            )
