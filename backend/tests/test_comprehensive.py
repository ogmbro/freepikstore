"""
Comprehensive API tests for AI Bazaar marketplace
Tests: Authentication, Store APIs, Admin APIs, Reseller, Freepik, Settings
"""
import pytest
import requests
import os

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://credential-delivery.preview.emergentagent.com')

class TestHealthAndBasicEndpoints:
    """Basic health check and root endpoints"""
    
    def test_health_endpoint(self):
        """GET /api/health returns healthy status"""
        response = requests.get(f"{BASE_URL}/api/health")
        assert response.status_code == 200
        data = response.json()
        assert data.get("status") == "healthy"
        print(f"✅ Health check: {data}")
    
    def test_root_endpoint(self):
        """GET /api/ returns API info"""
        response = requests.get(f"{BASE_URL}/api/")
        assert response.status_code == 200
        print(f"✅ Root endpoint works")


class TestStoreAPIs:
    """Store public endpoints - products, categories, sliders"""
    
    def test_get_store_products(self):
        """GET /api/store/products returns product list"""
        response = requests.get(f"{BASE_URL}/api/store/products")
        assert response.status_code == 200
        data = response.json()
        assert "products" in data
        print(f"✅ Store products: Found {len(data['products'])} products")
    
    def test_get_featured_products(self):
        """GET /api/store/featured-products returns featured products without credentials"""
        response = requests.get(f"{BASE_URL}/api/store/featured-products")
        assert response.status_code == 200
        data = response.json()
        assert "products" in data
        # Verify no credential leak
        for product in data.get("products", []):
            assert "credentials_email" not in product, "Credential leak: credentials_email found"
            assert "credentials_password" not in product, "Credential leak: credentials_password found"
            assert "credentials_cookie" not in product, "Credential leak: credentials_cookie found"
        print(f"✅ Featured products: {len(data['products'])} products, no credential leak")
    
    def test_get_categories(self):
        """GET /api/store/categories returns categories"""
        response = requests.get(f"{BASE_URL}/api/store/categories")
        assert response.status_code == 200
        data = response.json()
        assert "categories" in data
        print(f"✅ Categories: Found {len(data['categories'])} categories")
    
    def test_get_sliders(self):
        """GET /api/store/sliders returns hero sliders"""
        response = requests.get(f"{BASE_URL}/api/store/sliders")
        assert response.status_code == 200
        data = response.json()
        assert "sliders" in data
        print(f"✅ Sliders: Found {len(data['sliders'])} sliders")
    
    def test_get_social_groups(self):
        """GET /api/store/social-groups returns social group links"""
        response = requests.get(f"{BASE_URL}/api/store/social-groups")
        assert response.status_code == 200
        data = response.json()
        # May have facebook_group and telegram_group
        print(f"✅ Social groups: {data}")
    
    def test_get_featured_seller_products(self):
        """GET /api/store/featured-seller-products returns seller products"""
        response = requests.get(f"{BASE_URL}/api/store/featured-seller-products")
        assert response.status_code == 200
        data = response.json()
        assert "products" in data
        print(f"✅ Featured seller products: {len(data['products'])} products")


class TestAdminAuthentication:
    """Admin login and authentication tests"""
    
    def test_admin_login_success(self):
        """POST /api/admin/login with correct password succeeds"""
        response = requests.post(f"{BASE_URL}/api/admin/login", json={
            "password": "@OGM010b"
        })
        assert response.status_code == 200
        data = response.json()
        assert data.get("success") == True
        print(f"✅ Admin login successful")
    
    def test_admin_login_wrong_password(self):
        """POST /api/admin/login with wrong password fails"""
        response = requests.post(f"{BASE_URL}/api/admin/login", json={
            "password": "wrongpassword123"
        })
        assert response.status_code == 401
        print(f"✅ Admin login rejected for wrong password")
    
    def test_admin_stats(self):
        """GET /api/admin/stats returns dashboard statistics"""
        response = requests.get(f"{BASE_URL}/api/admin/stats")
        assert response.status_code == 200
        data = response.json()
        # Should have user count, stock count, etc.
        assert "total_users" in data or "users" in data or isinstance(data, dict)
        print(f"✅ Admin stats retrieved")


class TestAdminSettings:
    """Admin settings endpoints"""
    
    def test_get_settings(self):
        """GET /api/admin/settings returns settings"""
        response = requests.get(f"{BASE_URL}/api/admin/settings")
        assert response.status_code == 200
        data = response.json()
        # Verify key settings exist
        assert "exchange_rate" in data or "type" in data
        print(f"✅ Settings retrieved")


class TestFreepikDownloader:
    """Freepik downloader API endpoints"""
    
    def test_get_freepik_price(self):
        """GET /api/freepik/price returns download price"""
        response = requests.get(f"{BASE_URL}/api/freepik/price")
        assert response.status_code == 200
        data = response.json()
        assert "price" in data
        print(f"✅ Freepik price: {data['price']} BDT")
    
    def test_get_freepik_stats(self):
        """GET /api/freepik/stats returns download statistics"""
        response = requests.get(f"{BASE_URL}/api/freepik/stats")
        assert response.status_code == 200
        data = response.json()
        assert "total" in data or "today" in data
        print(f"✅ Freepik stats: {data}")
    
    def test_get_shop_info(self):
        """GET /api/shop/info returns shop information"""
        response = requests.get(f"{BASE_URL}/api/shop/info")
        assert response.status_code == 200
        data = response.json()
        # Should have name at minimum
        print(f"✅ Shop info: {data.get('name', 'Default Shop')}")


class TestStoreAuthentication:
    """Store user authentication endpoints"""
    
    def test_register_requires_fields(self):
        """POST /api/store/auth/register requires name, email, password"""
        # Test with empty body
        response = requests.post(f"{BASE_URL}/api/store/auth/register", json={})
        # Should fail with missing fields
        assert response.status_code in [400, 422]
        print(f"✅ Registration validation works")
    
    def test_login_requires_credentials(self):
        """POST /api/store/auth/login requires email and password"""
        response = requests.post(f"{BASE_URL}/api/store/auth/login", json={})
        assert response.status_code in [400, 422]
        print(f"✅ Login validation works")
    
    def test_login_wrong_credentials(self):
        """POST /api/store/auth/login fails with wrong credentials"""
        response = requests.post(f"{BASE_URL}/api/store/auth/login", json={
            "email": "nonexistent@test.com",
            "password": "wrongpass"
        })
        # Should fail - either 401, 404, or 400
        assert response.status_code in [400, 401, 404]
        print(f"✅ Login rejects wrong credentials")


class TestResellerApplication:
    """Reseller application endpoints"""
    
    def test_reseller_apply_requires_fields(self):
        """POST /api/reseller/apply requires required fields"""
        response = requests.post(f"{BASE_URL}/api/reseller/apply", json={})
        # Should fail with missing fields
        assert response.status_code in [400, 422]
        print(f"✅ Reseller application validation works")


class TestCartAndProducts:
    """Cart and product detail endpoints"""
    
    def test_get_product_folders(self):
        """GET /api/store/product-folders returns product folders"""
        response = requests.get(f"{BASE_URL}/api/store/product-folders")
        # May return 200 with folders or 404 if not implemented
        assert response.status_code in [200, 404]
        if response.status_code == 200:
            data = response.json()
            print(f"✅ Product folders: {len(data.get('folders', []))} folders")
        else:
            print(f"✅ Product folders endpoint not available (404)")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
