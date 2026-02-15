"""
Iteration 13 Backend Tests
Testing: 
1. Admin login with password '@OGM010b'
2. Featured products API - no credential leak
3. Store products API
4. Bot status check
"""
import pytest
import requests
import os

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://marketplace-deploy-2.preview.emergentagent.com')

class TestAdminLogin:
    """Test admin login functionality with specific password"""
    
    def test_admin_login_with_correct_password(self):
        """Test admin login with password '@OGM010b'"""
        response = requests.post(
            f"{BASE_URL}/api/admin/login",
            json={"password": "@OGM010b"}
        )
        
        print(f"Admin login status: {response.status_code}")
        print(f"Response: {response.text}")
        
        # Should succeed with correct password
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        assert data.get("success") == True, f"Expected success=True, got {data}"
        print("✅ Admin login with @OGM010b PASSED")
    
    def test_admin_login_with_wrong_password(self):
        """Test admin login fails with wrong password"""
        response = requests.post(
            f"{BASE_URL}/api/admin/login",
            json={"password": "wrongpassword"}
        )
        
        print(f"Wrong password status: {response.status_code}")
        
        # Should fail with 401
        assert response.status_code == 401, f"Expected 401, got {response.status_code}"
        print("✅ Wrong password rejection PASSED")


class TestFeaturedProductsNoCredentialLeak:
    """Test that featured products API does NOT return credentials"""
    
    def test_featured_products_no_credentials(self):
        """Verify /api/store/featured-products does NOT expose credential fields"""
        response = requests.get(f"{BASE_URL}/api/store/featured-products")
        
        print(f"Featured products status: {response.status_code}")
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        products = data.get("products", [])
        print(f"Number of featured products: {len(products)}")
        
        # Check each product for credential leak
        credential_fields = ["credentials_email", "credentials_password", "credentials_cookie", "credentials_custom", "credentials_type", "delivery_content"]
        
        leak_found = False
        for product in products:
            for field in credential_fields:
                if field in product:
                    print(f"❌ CREDENTIAL LEAK: Product '{product.get('name', 'unknown')}' contains '{field}'")
                    leak_found = True
        
        assert not leak_found, "Credential fields found in featured products response!"
        print("✅ No credential leak in featured products API - PASSED")
        
        # Verify products have expected structure
        if products:
            product = products[0]
            print(f"Sample product keys: {list(product.keys())}")
            assert "name" in product or "id" in product, "Product missing basic fields"


class TestStoreProducts:
    """Test store products API"""
    
    def test_store_products_api(self):
        """Verify /api/store/products returns products"""
        response = requests.get(f"{BASE_URL}/api/store/products")
        
        print(f"Store products status: {response.status_code}")
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        products = data.get("products", [])
        print(f"Number of store products: {len(products)}")
        
        # Should have products based on db info (111 cloud_stock)
        assert isinstance(products, list), "Products should be a list"
        print("✅ Store products API - PASSED")


class TestBackendHealth:
    """Test backend is running properly"""
    
    def test_health_endpoint(self):
        """Verify backend is healthy"""
        response = requests.get(f"{BASE_URL}/api/health")
        
        print(f"Health check status: {response.status_code}")
        assert response.status_code == 200
        
        data = response.json()
        assert data.get("status") == "healthy"
        print("✅ Backend health check - PASSED")
    
    def test_root_api_endpoint(self):
        """Verify root API responds"""
        response = requests.get(f"{BASE_URL}/api/")
        
        print(f"Root API status: {response.status_code}")
        assert response.status_code == 200
        print("✅ Root API endpoint - PASSED")


class TestAdminDashboard:
    """Test admin dashboard stats (authenticated check)"""
    
    def test_admin_stats_endpoint(self):
        """Verify admin stats endpoint returns data"""
        response = requests.get(f"{BASE_URL}/api/admin/stats")
        
        print(f"Admin stats status: {response.status_code}")
        assert response.status_code == 200
        
        data = response.json()
        # Verify expected fields exist
        assert "total_users" in data, "Missing total_users"
        assert "total_stock" in data, "Missing total_stock"
        print(f"Stats: {data}")
        print("✅ Admin stats endpoint - PASSED")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
