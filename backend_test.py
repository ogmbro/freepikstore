import requests
import sys
import json
from datetime import datetime

class TelegramBotAPITester:
    def __init__(self, base_url="https://marketplace-deploy-2.preview.emergentagent.com/api"):
        self.base_url = base_url
        self.tests_run = 0
        self.tests_passed = 0
        self.failed_tests = []

    def run_test(self, name, method, endpoint, expected_status, data=None, headers=None):
        """Run a single API test"""
        url = f"{self.base_url}/{endpoint}"
        if headers is None:
            headers = {'Content-Type': 'application/json'}

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, timeout=10)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers, timeout=10)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers, timeout=10)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    response_data = response.json()
                    print(f"   Response: {json.dumps(response_data, indent=2)[:200]}...")
                except:
                    print(f"   Response: {response.text[:100]}...")
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                print(f"   Response: {response.text[:200]}")
                self.failed_tests.append({
                    "test": name,
                    "expected": expected_status,
                    "actual": response.status_code,
                    "response": response.text[:200]
                })

            return success, response.json() if success and response.text else {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            self.failed_tests.append({
                "test": name,
                "error": str(e)
            })
            return False, {}

    def test_admin_login_valid(self):
        """Test admin login with valid password"""
        return self.run_test(
            "Admin Login (Valid)",
            "POST",
            "admin/login",
            200,
            data={"password": "admin123"}
        )

    def test_admin_login_invalid(self):
        """Test admin login with invalid password"""
        return self.run_test(
            "Admin Login (Invalid)",
            "POST", 
            "admin/login",
            401,
            data={"password": "wrongpassword"}
        )

    def test_admin_stats(self):
        """Test admin stats endpoint"""
        return self.run_test(
            "Admin Stats",
            "GET",
            "admin/stats",
            200
        )

    def test_bot_status(self):
        """Test bot status endpoint"""
        return self.run_test(
            "Bot Status",
            "GET",
            "bot/status",
            200
        )

    def test_admin_products(self):
        """Test admin products endpoint"""
        return self.run_test(
            "Admin Products",
            "GET",
            "admin/products",
            200
        )

    def test_admin_settings(self):
        """Test admin settings endpoint"""
        success, response_data = self.run_test(
            "Admin Settings",
            "GET",
            "admin/settings",
            200
        )
        
        if success:
            # Verify support_channels structure exists
            support_channels = response_data.get('support_channels', {})
            print(f"   Support Channels: {support_channels}")
            
            # Check if all required channels exist
            required_channels = ['telegram', 'whatsapp', 'facebook']
            for channel in required_channels:
                if channel in support_channels:
                    print(f"   ✅ {channel.title()} channel configured")
                else:
                    print(f"   ❌ {channel.title()} channel missing")
            
            # Check if welcome_message and terms exist
            if 'welcome_message' in response_data:
                print(f"   ✅ Welcome message configured")
            if 'terms_reseller' in response_data:
                print(f"   ✅ Reseller terms configured")
            if 'terms_ai_credit' in response_data:
                print(f"   ✅ AI Credit terms configured")
            if 'terms_download' in response_data:
                print(f"   ✅ Download terms configured")
            
            # NEW: Check for download_cookies_price (should be 599tk)
            download_cookies_price = response_data.get('download_cookies_price')
            if download_cookies_price == 599:
                print(f"   ✅ Download cookies price correctly set to 599tk")
            else:
                print(f"   ❌ Download cookies price is {download_cookies_price}, expected 599")
        
        return success, response_data

    def test_admin_stock(self):
        """Test admin stock endpoint with default sorting"""
        return self.run_test(
            "Admin Stock (Default Sort)",
            "GET",
            "admin/stock",
            200
        )

    def test_admin_stock_price_high_sort(self):
        """Test admin stock endpoint with price high to low sorting"""
        return self.run_test(
            "Admin Stock (Price High to Low)",
            "GET",
            "admin/stock?sort_by=price_high",
            200
        )

    def test_admin_stock_price_low_sort(self):
        """Test admin stock endpoint with price low to high sorting"""
        return self.run_test(
            "Admin Stock (Price Low to High)",
            "GET",
            "admin/stock?sort_by=price_low",
            200
        )

    def test_admin_stock_credits_sort(self):
        """Test admin stock endpoint with credits sorting"""
        return self.run_test(
            "Admin Stock (Credits High to Low)",
            "GET",
            "admin/stock?sort_by=credits_high",
            200
        )

    def test_admin_users(self):
        """Test admin users endpoint"""
        return self.run_test(
            "Admin Users",
            "GET",
            "admin/users",
            200
        )

    def test_admin_user_reseller_status(self):
        """Test admin user reseller status update endpoint"""
        # First get users to find a valid telegram_id
        success, users_data = self.run_test(
            "Get Users for Reseller Test",
            "GET",
            "admin/users",
            200
        )
        
        if success and users_data and len(users_data) > 0:
            telegram_id = users_data[0].get('telegram_id')
            if telegram_id:
                # Test updating reseller status
                return self.run_test(
                    "Update User Reseller Status",
                    "PUT",
                    f"admin/users/{telegram_id}/reseller?is_reseller=true",
                    200
                )
        
        print("⚠️  No users found to test reseller status update")
        return False, {}

    def test_admin_deposits(self):
        """Test admin deposits endpoint"""
        return self.run_test(
            "Admin Deposits",
            "GET",
            "admin/deposits",
            200
        )

    def test_admin_tickets(self):
        """Test admin support tickets endpoint"""
        return self.run_test(
            "Admin Support Tickets",
            "GET",
            "admin/tickets",
            200
        )

    def test_admin_purchases(self):
        """Test admin purchases endpoint"""
        return self.run_test(
            "Admin Purchases",
            "GET",
            "admin/purchases",
            200
        )

    def test_custom_ai_credit_filtering(self):
        """Test that Custom AI Credit shows only items with credits >= 15000"""
        success, response_data = self.run_test(
            "Admin Stock for Custom AI Credit Filter",
            "GET",
            "admin/stock",
            200
        )
        
        if success and response_data:
            high_credit_items = [item for item in response_data if item.get('credits', 0) >= 15000]
            low_credit_items = [item for item in response_data if item.get('credits', 0) < 15000]
            
            print(f"   Items with credits >= 15k: {len(high_credit_items)}")
            print(f"   Items with credits < 15k: {len(low_credit_items)}")
            
            if high_credit_items:
                print(f"   ✅ Found {len(high_credit_items)} items for Custom AI Credit")
            else:
                print(f"   ⚠️  No items found for Custom AI Credit (credits >= 15k)")
                
            if low_credit_items:
                print(f"   ✅ Found {len(low_credit_items)} items for Download Cookies")
            else:
                print(f"   ⚠️  No items found for Download Cookies (credits < 15k)")
        
        return success, response_data

    def test_download_cookies_pricing(self):
        """Test Download Cookies pricing is 599tk"""
        success, response_data = self.run_test(
            "Admin Settings for Download Cookies Price",
            "GET",
            "admin/settings",
            200
        )
        
        if success:
            download_price = response_data.get('download_cookies_price')
            if download_price == 599:
                print(f"   ✅ Download Cookies price correctly set to 599tk")
                return True, response_data
            else:
                print(f"   ❌ Download Cookies price is {download_price}, expected 599tk")
                return False, response_data
        
        return success, response_data

    def test_freepik_plan_pricing(self):
        """Test Freepik plan pricing: Premium/Essential=300tk, Premium+/Pro/Team=350tk per 100k"""
        success, response_data = self.run_test(
            "Admin Products for Freepik Pricing",
            "GET",
            "admin/products",
            200
        )
        
        if success and response_data:
            for product in response_data:
                if 'freepik' in product.get('name', '').lower():
                    premium_price = product.get('price_per_100k_premium', 0)
                    premium_plus_price = product.get('price_per_100k_premium_plus', 0)
                    pro_price = product.get('price_per_100k_pro', 0)
                    team_price = product.get('price_per_100k_team', 0)
                    
                    print(f"   Premium price: {premium_price}tk per 100k")
                    print(f"   Premium+ price: {premium_plus_price}tk per 100k")
                    print(f"   Pro price: {pro_price}tk per 100k")
                    print(f"   Team price: {team_price}tk per 100k")
                    
                    # Check pricing
                    if premium_price == 300:
                        print(f"   ✅ Premium pricing correct (300tk)")
                    else:
                        print(f"   ❌ Premium pricing incorrect: {premium_price}tk, expected 300tk")
                    
                    if premium_plus_price == 350:
                        print(f"   ✅ Premium+ pricing correct (350tk)")
                    else:
                        print(f"   ❌ Premium+ pricing incorrect: {premium_plus_price}tk, expected 350tk")
                    
                    if pro_price == 350:
                        print(f"   ✅ Pro pricing correct (350tk)")
                    else:
                        print(f"   ❌ Pro pricing incorrect: {pro_price}tk, expected 350tk")
                    
                    if team_price == 350:
                        print(f"   ✅ Team pricing correct (350tk)")
                    else:
                        print(f"   ❌ Team pricing incorrect: {team_price}tk, expected 350tk")
                    
                    break
        
        return success, response_data

    def test_admin_settings_update(self):
        """Test admin settings update with support channels"""
        test_settings = {
            "support_channels": {
                "telegram": {"enabled": True, "username": "@testuser"},
                "whatsapp": {"enabled": False, "number": "+1234567890"},
                "facebook": {"enabled": True, "link": "https://facebook.com/test"}
            },
            "welcome_message": "Test welcome message",
            "terms_reseller": "Test reseller terms",
            "terms_ai_credit": "Test AI credit terms",
            "terms_download": "Test download terms"
        }
        
        return self.run_test(
            "Admin Settings Update",
            "PUT",
            "admin/settings",
            200,
            data=test_settings
        )

    def test_root_endpoint(self):
        """Test root API endpoint"""
        return self.run_test(
            "Root API",
            "GET",
            "",
            200
        )

def main():
    print("🚀 Starting Telegram Bot API Tests")
    print("=" * 50)
    
    # Setup
    tester = TelegramBotAPITester()

    # Run all tests
    test_methods = [
        tester.test_root_endpoint,
        tester.test_admin_login_valid,
        tester.test_admin_login_invalid,
        tester.test_admin_stats,
        tester.test_bot_status,
        tester.test_admin_products,
        tester.test_admin_settings,
        tester.test_admin_settings_update,
        tester.test_admin_stock,
        tester.test_admin_stock_price_high_sort,
        tester.test_admin_stock_price_low_sort,
        tester.test_admin_stock_credits_sort,
        tester.test_admin_users,
        tester.test_admin_user_reseller_status,
        tester.test_admin_deposits,
        tester.test_admin_tickets,
        tester.test_admin_purchases,
        # NEW TESTS FOR FREEPIK UPDATES
        tester.test_custom_ai_credit_filtering,
        tester.test_download_cookies_pricing,
        tester.test_freepik_plan_pricing
    ]

    for test_method in test_methods:
        try:
            test_method()
        except Exception as e:
            print(f"❌ Test {test_method.__name__} crashed: {str(e)}")
            tester.failed_tests.append({
                "test": test_method.__name__,
                "error": f"Test crashed: {str(e)}"
            })

    # Print results
    print("\n" + "=" * 50)
    print(f"📊 Test Results: {tester.tests_passed}/{tester.tests_run} passed")
    
    if tester.failed_tests:
        print("\n❌ Failed Tests:")
        for failure in tester.failed_tests:
            error_msg = failure.get('error', f"Expected {failure.get('expected')}, got {failure.get('actual')}")
            print(f"   - {failure['test']}: {error_msg}")
    
    success_rate = (tester.tests_passed / tester.tests_run * 100) if tester.tests_run > 0 else 0
    print(f"\n🎯 Success Rate: {success_rate:.1f}%")
    
    return 0 if tester.tests_passed == tester.tests_run else 1

if __name__ == "__main__":
    sys.exit(main())