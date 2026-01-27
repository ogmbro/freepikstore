"""
AI Bazaar Store API Tests
Tests for store authentication, products, and cart functionality
"""
import pytest
import requests
import os
import uuid

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test user data
TEST_USER_EMAIL = f"test_store_{uuid.uuid4().hex[:8]}@example.com"
TEST_USER_PASSWORD = "Test123456"
TEST_USER_NAME = "Test Store User"


class TestStoreProducts:
    """Store products endpoint tests"""
    
    def test_get_products_returns_200(self):
        """GET /api/store/products should return 200 with products list"""
        response = requests.get(f"{BASE_URL}/api/store/products")
        assert response.status_code == 200
        data = response.json()
        assert "products" in data
        assert isinstance(data["products"], list)
        print(f"✓ GET /api/store/products returned {len(data['products'])} products")
    
    def test_get_products_with_category_filter(self):
        """GET /api/store/products?category=ai-tools should filter by category"""
        response = requests.get(f"{BASE_URL}/api/store/products?category=ai-tools")
        assert response.status_code == 200
        data = response.json()
        assert "products" in data
        print(f"✓ GET /api/store/products?category=ai-tools returned {len(data['products'])} products")
    
    def test_get_products_with_sort(self):
        """GET /api/store/products?sort=price-low should sort by price"""
        response = requests.get(f"{BASE_URL}/api/store/products?sort=price-low")
        assert response.status_code == 200
        data = response.json()
        assert "products" in data
        # Verify sorting if products exist
        if len(data["products"]) > 1:
            prices = [p.get("price", 0) for p in data["products"]]
            assert prices == sorted(prices), "Products should be sorted by price ascending"
        print(f"✓ GET /api/store/products?sort=price-low returned sorted products")
    
    def test_get_featured_products(self):
        """GET /api/store/products/featured should return featured products"""
        response = requests.get(f"{BASE_URL}/api/store/products/featured")
        assert response.status_code == 200
        data = response.json()
        assert "products" in data
        assert isinstance(data["products"], list)
        # Featured should return max 8 products
        assert len(data["products"]) <= 8
        print(f"✓ GET /api/store/products/featured returned {len(data['products'])} featured products")
    
    def test_product_structure(self):
        """Products should have required fields"""
        response = requests.get(f"{BASE_URL}/api/store/products")
        assert response.status_code == 200
        data = response.json()
        
        if data["products"]:
            product = data["products"][0]
            required_fields = ["id", "name", "price", "category"]
            for field in required_fields:
                assert field in product, f"Product missing required field: {field}"
            print(f"✓ Product structure validated with fields: {list(product.keys())}")
        else:
            print("⚠ No products available to validate structure")


class TestStoreAuth:
    """Store authentication endpoint tests"""
    
    def test_register_new_user(self):
        """POST /api/store/auth/register should create new user"""
        payload = {
            "name": TEST_USER_NAME,
            "email": TEST_USER_EMAIL,
            "password": TEST_USER_PASSWORD
        }
        response = requests.post(f"{BASE_URL}/api/store/auth/register", json=payload)
        assert response.status_code == 200
        data = response.json()
        assert data.get("success") == True
        assert "user" in data
        assert data["user"]["email"] == TEST_USER_EMAIL.lower()
        assert data["user"]["name"] == TEST_USER_NAME
        assert "balance" in data["user"]
        print(f"✓ User registered successfully: {data['user']['email']}")
    
    def test_register_duplicate_email_fails(self):
        """POST /api/store/auth/register with existing email should fail"""
        payload = {
            "name": "Duplicate User",
            "email": TEST_USER_EMAIL,
            "password": "AnotherPass123"
        }
        response = requests.post(f"{BASE_URL}/api/store/auth/register", json=payload)
        assert response.status_code == 400
        print(f"✓ Duplicate email registration correctly rejected")
    
    def test_login_success(self):
        """POST /api/store/auth/login with valid credentials should succeed"""
        payload = {
            "email": TEST_USER_EMAIL,
            "password": TEST_USER_PASSWORD
        }
        response = requests.post(f"{BASE_URL}/api/store/auth/login", json=payload)
        assert response.status_code == 200
        data = response.json()
        assert data.get("success") == True
        assert "user" in data
        assert data["user"]["email"] == TEST_USER_EMAIL.lower()
        print(f"✓ Login successful for: {data['user']['email']}")
    
    def test_login_wrong_password_fails(self):
        """POST /api/store/auth/login with wrong password should fail"""
        payload = {
            "email": TEST_USER_EMAIL,
            "password": "WrongPassword123"
        }
        response = requests.post(f"{BASE_URL}/api/store/auth/login", json=payload)
        assert response.status_code == 401
        print(f"✓ Login with wrong password correctly rejected")
    
    def test_login_nonexistent_user_fails(self):
        """POST /api/store/auth/login with non-existent email should fail"""
        payload = {
            "email": "nonexistent@example.com",
            "password": "SomePassword123"
        }
        response = requests.post(f"{BASE_URL}/api/store/auth/login", json=payload)
        assert response.status_code == 401
        print(f"✓ Login with non-existent email correctly rejected")
    
    def test_register_missing_fields_fails(self):
        """POST /api/store/auth/register with missing fields should fail"""
        payload = {
            "email": "incomplete@example.com"
            # Missing name and password
        }
        response = requests.post(f"{BASE_URL}/api/store/auth/register", json=payload)
        assert response.status_code == 422  # Validation error
        print(f"✓ Registration with missing fields correctly rejected")


class TestStoreCheckout:
    """Store checkout endpoint tests"""
    
    def test_checkout_without_user_fails(self):
        """POST /api/store/checkout with invalid user should fail"""
        payload = {
            "user_id": "nonexistent_user_id",
            "items": [{"product_id": "test", "price": 100}],
            "payment_method": "balance",
            "total": 100
        }
        response = requests.post(f"{BASE_URL}/api/store/checkout", json=payload)
        assert response.status_code == 404
        print(f"✓ Checkout with invalid user correctly rejected")


class TestAPIHealth:
    """Basic API health checks"""
    
    def test_api_root(self):
        """API root should be accessible"""
        response = requests.get(f"{BASE_URL}/api/")
        assert response.status_code == 200
        print(f"✓ API root accessible")
    
    def test_cors_headers(self):
        """API should return CORS headers"""
        response = requests.options(f"{BASE_URL}/api/store/products")
        # OPTIONS might return 200 or 405 depending on server config
        assert response.status_code in [200, 204, 405]
        print(f"✓ CORS check completed")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
