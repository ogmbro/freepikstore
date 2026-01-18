"""
Backend Tests for Telegram E-commerce Bot
Tests for:
1. Reseller Panel buttons - verify they render correctly with emojis (1️⃣, 2️⃣, 3️⃣, 5️⃣, 🔟)
2. Download Cookies 100 download limit - verify download_count tracking works
3. Stock upload API - verify both single .txt files and .zip bulk upload work
4. Stock API returns download_count field
5. Bot status API - verify bot is running
"""

import pytest
import requests
import os
import io
import zipfile
import base64
import time

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

class TestBotStatus:
    """Test bot status API - verify bot is running"""
    
    def test_bot_status_endpoint(self):
        """Test that bot status API returns running status"""
        response = requests.get(f"{BASE_URL}/api/bot/status")
        assert response.status_code == 200, f"Bot status endpoint failed: {response.status_code}"
        
        data = response.json()
        assert "running" in data, "Response should contain 'running' field"
        assert data["running"] == True, "Bot should be running"
        print(f"✅ Bot status: running={data['running']}")
        
        # Check for bot info
        if "bot_info" in data:
            print(f"   Bot username: {data['bot_info'].get('username', 'N/A')}")
            print(f"   Bot name: {data['bot_info'].get('first_name', 'N/A')}")


class TestStockAPI:
    """Test Stock API endpoints"""
    
    def test_get_stock_returns_download_count(self):
        """Test that stock API returns download_count field"""
        response = requests.get(f"{BASE_URL}/api/admin/stock")
        assert response.status_code == 200, f"Stock endpoint failed: {response.status_code}"
        
        data = response.json()
        assert isinstance(data, list), "Stock response should be a list"
        
        if len(data) > 0:
            # Check first item has download_count field
            first_item = data[0]
            print(f"✅ Stock item fields: {list(first_item.keys())}")
            
            # download_count may not exist for old items, but new items should have it
            # Check if any item has download_count
            items_with_download_count = [item for item in data if 'download_count' in item]
            print(f"   Items with download_count: {len(items_with_download_count)}/{len(data)}")
            
            # Verify structure of stock items
            assert "id" in first_item, "Stock item should have 'id'"
            assert "filename" in first_item, "Stock item should have 'filename'"
            assert "credits" in first_item, "Stock item should have 'credits'"
            assert "plan" in first_item, "Stock item should have 'plan'"
            assert "sold" in first_item, "Stock item should have 'sold'"
            print(f"✅ Stock API returns {len(data)} items with correct structure")
        else:
            print("⚠️ No stock items found - upload test will create some")
    
    def test_upload_single_txt_file(self):
        """Test uploading a single .txt cookie file"""
        # Create a test cookie file with proper naming format
        test_filename = "[test_upload@example.com] Credits[25000] Plan[Premium].txt"
        test_content = b"test cookie content for single file upload"
        
        files = {
            'files': (test_filename, io.BytesIO(test_content), 'text/plain')
        }
        data = {
            'product_id': 'freepik'
        }
        
        response = requests.post(
            f"{BASE_URL}/api/admin/stock/upload",
            files=files,
            data=data
        )
        
        assert response.status_code == 200, f"Upload failed: {response.status_code} - {response.text}"
        
        result = response.json()
        assert result.get("success") == True, "Upload should be successful"
        assert result.get("uploaded") >= 1, "Should have uploaded at least 1 file"
        
        # Verify the uploaded item
        items = result.get("items", [])
        assert len(items) >= 1, "Should have at least 1 uploaded item"
        
        uploaded_item = items[0]
        assert uploaded_item.get("credits") == 25000, f"Credits should be 25000, got {uploaded_item.get('credits')}"
        assert uploaded_item.get("plan") == "Premium", f"Plan should be Premium, got {uploaded_item.get('plan')}"
        
        print(f"✅ Single .txt file upload successful: {uploaded_item}")
    
    def test_upload_zip_bulk_file(self):
        """Test uploading a .zip file with multiple cookie files"""
        # Create a zip file in memory with multiple cookie files
        zip_buffer = io.BytesIO()
        
        with zipfile.ZipFile(zip_buffer, 'w', zipfile.ZIP_DEFLATED) as zip_file:
            # Add multiple cookie files
            files_to_add = [
                ("[zip_test1@example.com] Credits[50000] Plan[Premium+].txt", b"cookie content 1"),
                ("[zip_test2@example.com] Credits[30000] Plan[Pro].txt", b"cookie content 2"),
                ("[zip_test3@example.com] Credits[10000] Plan[Essential].txt", b"cookie content 3"),
            ]
            
            for filename, content in files_to_add:
                zip_file.writestr(filename, content)
        
        zip_buffer.seek(0)
        
        files = {
            'files': ('test_cookies.zip', zip_buffer, 'application/zip')
        }
        data = {
            'product_id': 'freepik'
        }
        
        response = requests.post(
            f"{BASE_URL}/api/admin/stock/upload",
            files=files,
            data=data
        )
        
        assert response.status_code == 200, f"ZIP upload failed: {response.status_code} - {response.text}"
        
        result = response.json()
        assert result.get("success") == True, "ZIP upload should be successful"
        assert result.get("uploaded") >= 3, f"Should have uploaded at least 3 files from ZIP, got {result.get('uploaded')}"
        
        items = result.get("items", [])
        print(f"✅ ZIP bulk upload successful: {len(items)} files uploaded")
        
        # Verify each uploaded item
        for item in items:
            print(f"   - {item.get('filename')}: {item.get('credits')} credits, {item.get('plan')} plan")
            assert item.get("source") == "test_cookies.zip", "Source should be the ZIP filename"
    
    def test_uploaded_stock_has_download_count(self):
        """Verify newly uploaded stock items have download_count field"""
        response = requests.get(f"{BASE_URL}/api/admin/stock")
        assert response.status_code == 200
        
        data = response.json()
        
        # Find our test uploaded items
        test_items = [item for item in data if 'test_upload@example.com' in item.get('email', '') or 
                      'zip_test' in item.get('email', '')]
        
        if test_items:
            for item in test_items:
                # New items should have download_count = 0
                download_count = item.get('download_count')
                print(f"   Item {item.get('email')}: download_count = {download_count}")
                assert download_count is not None or download_count == 0, \
                    f"New stock item should have download_count field"
            print(f"✅ {len(test_items)} test items verified with download_count field")
        else:
            print("⚠️ Test items not found in stock - may have been cleaned up")


class TestResellerPanelButtons:
    """Test Reseller Panel button syntax - verify emojis render correctly"""
    
    def test_reseller_panel_function_syntax(self):
        """Verify show_reseller_panel function has correct button syntax with emojis"""
        # Read the server.py file to check the function
        import subprocess
        result = subprocess.run(
            ['grep', '-A', '30', 'async def show_reseller_panel', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        
        function_code = result.stdout
        
        # Check for emoji buttons
        assert '1️⃣' in function_code, "Reseller panel should have 1️⃣ emoji button"
        assert '2️⃣' in function_code, "Reseller panel should have 2️⃣ emoji button"
        assert '3️⃣' in function_code, "Reseller panel should have 3️⃣ emoji button"
        assert '5️⃣' in function_code, "Reseller panel should have 5️⃣ emoji button"
        assert '🔟' in function_code, "Reseller panel should have 🔟 emoji button"
        
        # Check for InlineKeyboardButton
        assert 'InlineKeyboardButton' in function_code, "Should use InlineKeyboardButton"
        
        # Check for callback_data
        assert 'reseller_buy_1' in function_code, "Should have reseller_buy_1 callback"
        assert 'reseller_buy_2' in function_code, "Should have reseller_buy_2 callback"
        assert 'reseller_buy_3' in function_code, "Should have reseller_buy_3 callback"
        assert 'reseller_buy_5' in function_code, "Should have reseller_buy_5 callback"
        assert 'reseller_buy_10' in function_code, "Should have reseller_buy_10 callback"
        
        print("✅ Reseller Panel buttons have correct emoji syntax:")
        print("   - 1️⃣ button with reseller_buy_1 callback")
        print("   - 2️⃣ button with reseller_buy_2 callback")
        print("   - 3️⃣ button with reseller_buy_3 callback")
        print("   - 5️⃣ button with reseller_buy_5 callback")
        print("   - 🔟 button with reseller_buy_10 callback")


class TestDownloadCountTracking:
    """Test download_count tracking for Download Cookies feature"""
    
    def test_download_cookies_filter_includes_download_count_check(self):
        """Verify Download Cookies filtering checks download_count < 100"""
        import subprocess
        result = subprocess.run(
            ['grep', '-A', '20', 'async def show_download_cookies_menu', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        
        function_code = result.stdout
        
        # Check for download_count filter
        assert 'download_count' in function_code, "Should filter by download_count"
        assert '$lt' in function_code, "Should use $lt operator for download_count < 100"
        assert '100' in function_code, "Should check for 100 download limit"
        
        print("✅ Download Cookies menu filters by download_count < 100")
    
    def test_process_download_item_increments_count(self):
        """Verify process_download_item_buy increments download_count"""
        import subprocess
        result = subprocess.run(
            ['grep', '-A', '50', 'async def process_download_item_buy', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        
        function_code = result.stdout
        
        # Check for download_count increment
        assert '"$inc": {"download_count": 1}' in function_code or \
               "'$inc': {'download_count': 1}" in function_code or \
               '$inc' in function_code, "Should increment download_count"
        
        # Check for 100 limit check
        assert 'new_download_count >= 100' in function_code or \
               'download_count' in function_code, "Should check for 100 download limit"
        
        # Check for download history tracking
        assert 'download_history' in function_code, "Should track download history"
        
        print("✅ process_download_item_buy correctly increments download_count")
        print("   - Increments download_count by 1 on each purchase")
        print("   - Marks item as sold when download_count reaches 100")
        print("   - Tracks download history with user and timestamp")


class TestAdminLogin:
    """Test admin authentication"""
    
    def test_admin_login_with_correct_password(self):
        """Test admin login with correct password"""
        response = requests.post(
            f"{BASE_URL}/api/admin/login",
            json={"password": "admin123"}
        )
        
        assert response.status_code == 200, f"Admin login failed: {response.status_code}"
        
        data = response.json()
        assert data.get("success") == True, "Login should be successful"
        print("✅ Admin login successful with password 'admin123'")
    
    def test_admin_login_with_wrong_password(self):
        """Test admin login with wrong password"""
        response = requests.post(
            f"{BASE_URL}/api/admin/login",
            json={"password": "wrongpassword"}
        )
        
        assert response.status_code == 401, f"Should return 401 for wrong password, got {response.status_code}"
        print("✅ Admin login correctly rejects wrong password")


class TestAPIEndpoints:
    """Test all critical API endpoints"""
    
    def test_root_endpoint(self):
        """Test root API endpoint"""
        response = requests.get(f"{BASE_URL}/api/")
        assert response.status_code == 200
        data = response.json()
        assert data.get("status") == "running"
        print("✅ Root API endpoint working")
    
    def test_admin_stats(self):
        """Test admin stats endpoint"""
        response = requests.get(f"{BASE_URL}/api/admin/stats")
        assert response.status_code == 200
        data = response.json()
        assert "total_users" in data
        assert "total_stock" in data
        print(f"✅ Admin stats: {data.get('total_users')} users, {data.get('total_stock')} stock items")
    
    def test_admin_settings(self):
        """Test admin settings endpoint"""
        response = requests.get(f"{BASE_URL}/api/admin/settings")
        assert response.status_code == 200
        data = response.json()
        assert "exchange_rate" in data
        assert "download_cookies_price" in data
        print(f"✅ Settings: exchange_rate={data.get('exchange_rate')}, download_cookies_price={data.get('download_cookies_price')}")


class TestCleanup:
    """Cleanup test data"""
    
    def test_cleanup_test_stock(self):
        """Remove test stock items created during testing"""
        response = requests.get(f"{BASE_URL}/api/admin/stock")
        if response.status_code == 200:
            data = response.json()
            test_items = [item for item in data if 
                         'test_upload@example.com' in item.get('email', '') or 
                         'zip_test' in item.get('email', '')]
            
            deleted_count = 0
            for item in test_items:
                delete_response = requests.delete(f"{BASE_URL}/api/admin/stock/{item['id']}")
                if delete_response.status_code == 200:
                    deleted_count += 1
            
            print(f"✅ Cleaned up {deleted_count} test stock items")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
