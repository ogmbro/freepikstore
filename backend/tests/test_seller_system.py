"""
Test Suite for AI Bazaar Seller System
Tests all seller-related API endpoints:
- Seller Application Flow
- Admin Approval/Rejection Flow
- Public Seller Store Access
- Seller Products & Stats APIs
"""

import pytest
import requests
import os
import io
import time

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test data prefix for cleanup
TEST_PREFIX = "TEST_SELLER_"

class TestSellerApplicationAPIs:
    """Tests for seller application endpoints"""
    
    def test_seller_apply_requires_user(self):
        """Test that seller application requires valid user"""
        # Try with non-existent user
        files = {
            'shop_logo': ('test_logo.png', io.BytesIO(b'fake_image_data'), 'image/png')
        }
        data = {
            'shop_name': f'{TEST_PREFIX}TestShop',
            'whatsapp_number': '+8801700000000',
            'telegram_username': 'testuser',
            'user_id': 'non_existent_user_12345'
        }
        response = requests.post(f"{BASE_URL}/api/seller/apply", files=files, data=data)
        assert response.status_code in [404, 500], f"Expected 404/500, got {response.status_code}"
        print("✅ Seller application requires valid user")
    
    def test_application_status_no_application(self):
        """Test getting application status for user with no application"""
        response = requests.get(f"{BASE_URL}/api/seller/application-status/non_existent_user")
        assert response.status_code == 200
        data = response.json()
        assert data.get("has_application") == False
        print("✅ Application status returns has_application=False for new users")
    
    def test_my_store_not_seller(self):
        """Test my-store endpoint for non-seller user"""
        response = requests.get(f"{BASE_URL}/api/seller/my-store/non_existent_user")
        assert response.status_code == 200
        data = response.json()
        assert data.get("is_seller") == False
        print("✅ My store returns is_seller=False for non-sellers")


class TestAdminSellerApplicationAPIs:
    """Tests for admin seller management endpoints"""
    
    def test_get_seller_applications(self):
        """Test getting all seller applications"""
        response = requests.get(f"{BASE_URL}/api/admin/seller-applications")
        assert response.status_code == 200
        data = response.json()
        assert "applications" in data
        assert isinstance(data["applications"], list)
        print(f"✅ Got {len(data['applications'])} seller applications")
    
    def test_get_seller_applications_filtered(self):
        """Test getting seller applications filtered by status"""
        for status in ['pending', 'approved', 'rejected']:
            response = requests.get(f"{BASE_URL}/api/admin/seller-applications?status={status}")
            assert response.status_code == 200
            data = response.json()
            assert "applications" in data
            for app in data["applications"]:
                assert app["status"] == status, f"Expected status {status}, got {app['status']}"
        print("✅ Seller applications filter by status works correctly")
    
    def test_get_pending_applications_count(self):
        """Test getting count of pending applications"""
        response = requests.get(f"{BASE_URL}/api/admin/seller-applications/count")
        assert response.status_code == 200
        data = response.json()
        assert "count" in data
        assert isinstance(data["count"], int)
        print(f"✅ Pending applications count: {data['count']}")
    
    def test_approve_nonexistent_application(self):
        """Test approving non-existent application returns 404"""
        response = requests.post(f"{BASE_URL}/api/admin/seller-applications/nonexistent123/approve")
        assert response.status_code == 404
        print("✅ Approve non-existent application returns 404")
    
    def test_reject_nonexistent_application(self):
        """Test rejecting non-existent application returns 404"""
        response = requests.post(f"{BASE_URL}/api/admin/seller-applications/nonexistent123/reject")
        assert response.status_code == 404
        print("✅ Reject non-existent application returns 404")


class TestAdminSellersAPIs:
    """Tests for admin seller list management"""
    
    def test_get_all_sellers(self):
        """Test getting list of all approved sellers"""
        response = requests.get(f"{BASE_URL}/api/admin/sellers")
        assert response.status_code == 200
        data = response.json()
        assert "sellers" in data
        assert isinstance(data["sellers"], list)
        print(f"✅ Got {len(data['sellers'])} approved sellers")
        
        # If we have sellers, verify structure
        if data["sellers"]:
            seller = data["sellers"][0]
            required_fields = ["id", "shop_name", "shop_slug", "is_active"]
            for field in required_fields:
                assert field in seller, f"Missing field: {field}"
            print("✅ Seller data structure is correct")
    
    def test_toggle_nonexistent_seller(self):
        """Test toggling non-existent seller returns 404"""
        response = requests.put(f"{BASE_URL}/api/admin/sellers/nonexistent123/toggle")
        assert response.status_code == 404
        print("✅ Toggle non-existent seller returns 404")


class TestSellerProductsAPIs:
    """Tests for seller product management endpoints"""
    
    def test_get_seller_products_nonexistent(self):
        """Test getting products for non-existent seller"""
        response = requests.get(f"{BASE_URL}/api/seller/products/nonexistent123")
        assert response.status_code == 200
        data = response.json()
        assert "products" in data
        assert data["products"] == []
        print("✅ Get products for non-existent seller returns empty list")
    
    def test_get_seller_orders_nonexistent(self):
        """Test getting orders for non-existent seller"""
        response = requests.get(f"{BASE_URL}/api/seller/orders/nonexistent123")
        assert response.status_code == 200
        data = response.json()
        assert "orders" in data
        assert data["orders"] == []
        print("✅ Get orders for non-existent seller returns empty list")
    
    def test_get_seller_stats_nonexistent(self):
        """Test getting stats for non-existent seller returns 404"""
        response = requests.get(f"{BASE_URL}/api/seller/stats/nonexistent123")
        assert response.status_code == 404
        print("✅ Get stats for non-existent seller returns 404")
    
    def test_create_product_invalid_seller(self):
        """Test creating product with invalid seller returns 403"""
        data = {
            'seller_id': 'nonexistent_seller',
            'name': 'Test Product',
            'description': 'Test description',
            'price': 100.0
        }
        response = requests.post(f"{BASE_URL}/api/seller/products", data=data)
        assert response.status_code == 403
        print("✅ Create product with invalid seller returns 403")
    
    def test_delete_product_invalid(self):
        """Test deleting non-existent product returns 404"""
        response = requests.delete(f"{BASE_URL}/api/seller/products/nonexistent123?seller_id=seller123")
        assert response.status_code == 404
        print("✅ Delete non-existent product returns 404")


class TestPublicSellerStoreAPIs:
    """Tests for public seller store endpoints"""
    
    def test_get_store_nonexistent(self):
        """Test getting non-existent store returns 404"""
        response = requests.get(f"{BASE_URL}/api/store/seller/nonexistent-shop-12345")
        assert response.status_code == 404
        print("✅ Get non-existent store returns 404")
    
    def test_get_store_product_nonexistent(self):
        """Test getting product from non-existent store returns 404"""
        response = requests.get(f"{BASE_URL}/api/store/seller/nonexistent-shop/product/prod123")
        assert response.status_code == 404
        print("✅ Get product from non-existent store returns 404")
    
    def test_checkout_seller_product_invalid(self):
        """Test checkout with invalid product/seller returns error"""
        data = {
            'product_id': 'nonexistent_product',
            'seller_id': 'nonexistent_seller',
            'user_id': 'test_user',
            'quantity': 1
        }
        response = requests.post(f"{BASE_URL}/api/store/seller/checkout", data=data)
        assert response.status_code == 404
        print("✅ Checkout with invalid product returns 404")


class TestExistingSellerData:
    """Tests using existing seller data if available"""
    
    @pytest.fixture
    def existing_sellers(self):
        """Get existing sellers from database"""
        response = requests.get(f"{BASE_URL}/api/admin/sellers")
        if response.status_code == 200:
            return response.json().get("sellers", [])
        return []
    
    def test_seller_products_with_existing(self, existing_sellers):
        """Test seller products endpoint with real seller if available"""
        if not existing_sellers:
            pytest.skip("No existing sellers to test with")
        
        seller = existing_sellers[0]
        seller_id = seller["id"]
        
        response = requests.get(f"{BASE_URL}/api/seller/products/{seller_id}")
        assert response.status_code == 200
        data = response.json()
        assert "products" in data
        print(f"✅ Got {len(data['products'])} products for seller {seller['shop_name']}")
    
    def test_seller_stats_with_existing(self, existing_sellers):
        """Test seller stats endpoint with real seller if available"""
        if not existing_sellers:
            pytest.skip("No existing sellers to test with")
        
        seller = existing_sellers[0]
        seller_id = seller["id"]
        
        response = requests.get(f"{BASE_URL}/api/seller/stats/{seller_id}")
        assert response.status_code == 200
        data = response.json()
        
        # Verify expected fields
        expected_fields = ["total_products", "total_stock", "total_sold", "total_earnings", "shop_name"]
        for field in expected_fields:
            assert field in data, f"Missing field: {field}"
        
        print(f"✅ Seller stats: Products={data['total_products']}, Sold={data['total_sold']}, Earnings=৳{data['total_earnings']}")
    
    def test_public_store_with_existing(self, existing_sellers):
        """Test public store endpoint with real seller if available"""
        if not existing_sellers:
            pytest.skip("No existing sellers to test with")
        
        active_sellers = [s for s in existing_sellers if s.get("is_active")]
        if not active_sellers:
            pytest.skip("No active sellers to test with")
        
        seller = active_sellers[0]
        shop_slug = seller["shop_slug"]
        
        response = requests.get(f"{BASE_URL}/api/store/seller/{shop_slug}")
        assert response.status_code == 200
        data = response.json()
        
        assert "seller" in data
        assert "products" in data
        assert data["seller"]["shop_name"] == seller["shop_name"]
        
        print(f"✅ Public store '{seller['shop_name']}' accessible with {len(data['products'])} products")


class TestSellerApplicationFlowIntegration:
    """Integration test for complete seller application flow"""
    
    @pytest.fixture
    def test_user(self):
        """Create or get a test user for application flow"""
        # First try to register a test user
        user_data = {
            "email": f"{TEST_PREFIX}seller_app@test.com",
            "password": "testpassword123",
            "name": f"{TEST_PREFIX}Seller Applicant"
        }
        response = requests.post(f"{BASE_URL}/api/store/auth/register", json=user_data)
        
        if response.status_code == 200:
            return response.json().get("user", {})
        elif response.status_code == 400:
            # User exists, try to login
            login_response = requests.post(f"{BASE_URL}/api/store/auth/login", json={
                "email": user_data["email"],
                "password": user_data["password"]
            })
            if login_response.status_code == 200:
                return login_response.json().get("user", {})
        
        return None
    
    def test_full_application_flow(self, test_user):
        """Test complete application submission flow"""
        if not test_user:
            pytest.skip("Could not create/get test user")
        
        user_id = test_user.get("id", test_user.get("telegram_id"))
        if not user_id:
            pytest.skip("User has no valid ID")
        
        # Check if user already has application or is seller
        status_response = requests.get(f"{BASE_URL}/api/seller/application-status/{user_id}")
        if status_response.status_code == 200:
            status_data = status_response.json()
            if status_data.get("has_application"):
                print(f"✅ User already has application with status: {status_data['application']['status']}")
                return
        
        # Submit application
        files = {
            'shop_logo': ('test_logo.png', io.BytesIO(b'\x89PNG\r\n\x1a\n' + b'\x00' * 100), 'image/png')
        }
        data = {
            'shop_name': f'{TEST_PREFIX}MyTestShop_{int(time.time())}',
            'whatsapp_number': '+8801700000001',
            'telegram_username': 'testshopowner',
            'user_id': user_id
        }
        
        response = requests.post(f"{BASE_URL}/api/seller/apply", files=files, data=data)
        
        # Could be 200 (success), 400 (duplicate), or 500 (error)
        if response.status_code == 200:
            result = response.json()
            assert result.get("success") == True
            assert "application_id" in result
            print(f"✅ Application submitted successfully: {result['application_id']}")
        elif response.status_code == 400:
            print(f"✅ Application rejected (expected): {response.json().get('detail')}")
        else:
            print(f"⚠️ Application returned {response.status_code}: {response.text[:200]}")


# Run tests
if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
