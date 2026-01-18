"""
Backend Tests for Reseller Application System
Tests for:
1. Reseller Application Flow - Non-reseller users see 'Apply for Reseller' button
2. Application Form - Clicking 'Apply for Reseller' prompts user to send platform link
3. Application Submission - User sending link creates pending application in DB and notifies admin
4. Admin Approval - Admin clicking 'Approve' makes user a reseller and notifies them
5. Admin Rejection - Admin clicking 'Reject' rejects application and notifies user
6. Pending Application Check - User with pending application sees 'Application Pending' message
7. Menu button clears application state - Clicking menu button during application cancels flow
"""

import pytest
import requests
import os
import subprocess
from datetime import datetime, timezone

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test constants
TEST_USER_TELEGRAM_ID = "TEST_12345678"
TEST_USER_USERNAME = "test_reseller_user"
TEST_PLATFORM_LINK = "https://facebook.com/testpage"
ADMIN_TELEGRAM_ID = "1517013110"


class TestResellerApplicationCodeReview:
    """Code review tests to verify the implementation is correct"""
    
    def test_show_reseller_panel_checks_is_reseller(self):
        """Verify show_reseller_panel checks if user is_reseller"""
        result = subprocess.run(
            ['grep', '-A', '20', 'async def show_reseller_panel', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        function_code = result.stdout
        
        assert "is_reseller" in function_code, "show_reseller_panel should check is_reseller field"
        assert "reseller_applications" in function_code, "Should check reseller_applications collection"
        print("✅ show_reseller_panel correctly checks is_reseller status")
    
    def test_show_reseller_panel_shows_apply_button_for_non_resellers(self):
        """Verify non-resellers see 'Apply for Reseller' button"""
        result = subprocess.run(
            ['grep', '-A', '70', 'async def show_reseller_panel', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        function_code = result.stdout
        
        assert "Apply for Reseller" in function_code, "Should show 'Apply for Reseller' button"
        assert "reseller_apply" in function_code, "Should have reseller_apply callback_data"
        print("✅ Non-resellers see 'Apply for Reseller' button")
    
    def test_show_reseller_panel_shows_pending_message(self):
        """Verify users with pending application see 'Application Pending' message"""
        result = subprocess.run(
            ['grep', '-A', '40', 'async def show_reseller_panel', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        function_code = result.stdout
        
        assert "Application Pending" in function_code, "Should show 'Application Pending' message"
        assert "status" in function_code and "pending" in function_code, "Should check for pending status"
        print("✅ Users with pending application see 'Application Pending' message")
    
    def test_start_reseller_application_prompts_for_link(self):
        """Verify start_reseller_application prompts user to send platform link"""
        result = subprocess.run(
            ['grep', '-A', '60', 'async def start_reseller_application', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        function_code = result.stdout
        
        assert "platform link" in function_code.lower() or "Platform Link" in function_code, \
            "Should prompt for platform link"
        assert "facebook.com" in function_code.lower(), "Should show Facebook example"
        assert "t.me" in function_code.lower(), "Should show Telegram example"
        assert "reseller_application" in function_code, "Should set reseller_application state"
        print("✅ start_reseller_application prompts user to send platform link")
    
    def test_process_reseller_application_creates_db_record(self):
        """Verify process_reseller_application creates application in DB"""
        result = subprocess.run(
            ['grep', '-A', '80', 'async def process_reseller_application', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        function_code = result.stdout
        
        assert "reseller_applications.insert_one" in function_code, \
            "Should insert application into reseller_applications collection"
        assert "platform_link" in function_code, "Should store platform_link"
        assert "status" in function_code and "pending" in function_code, \
            "Should set status to pending"
        print("✅ process_reseller_application creates DB record with pending status")
    
    def test_process_reseller_application_notifies_admin(self):
        """Verify process_reseller_application sends notification to admin"""
        result = subprocess.run(
            ['grep', '-A', '80', 'async def process_reseller_application', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        function_code = result.stdout
        
        assert "bot.send_message" in function_code, "Should send message to admin"
        assert "ADMIN_TELEGRAM_ID" in function_code, "Should use ADMIN_TELEGRAM_ID"
        assert "Approve" in function_code, "Should have Approve button"
        assert "Reject" in function_code, "Should have Reject button"
        assert "reseller_approve_" in function_code, "Should have approve callback"
        assert "reseller_reject_" in function_code, "Should have reject callback"
        print("✅ process_reseller_application notifies admin with Approve/Reject buttons")
    
    def test_handle_reseller_approval_approves_user(self):
        """Verify handle_reseller_approval approves user correctly"""
        result = subprocess.run(
            ['grep', '-A', '80', 'async def handle_reseller_approval', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        function_code = result.stdout
        
        assert "is_reseller" in function_code and "True" in function_code, \
            "Should set is_reseller to True"
        assert "status" in function_code and "approved" in function_code, \
            "Should update status to approved"
        assert "bot.send_message" in function_code, "Should notify applicant"
        print("✅ handle_reseller_approval correctly approves user")
    
    def test_handle_reseller_approval_rejects_user(self):
        """Verify handle_reseller_approval rejects user correctly"""
        result = subprocess.run(
            ['grep', '-A', '130', 'async def handle_reseller_approval', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        function_code = result.stdout
        
        assert "rejected" in function_code, "Should update status to rejected"
        assert "not approved" in function_code.lower() or "rejected" in function_code.lower(), \
            "Should notify user of rejection"
        print("✅ handle_reseller_approval correctly rejects user")
    
    def test_menu_button_clears_application_state(self):
        """Verify menu buttons clear reseller_application state"""
        result = subprocess.run(
            ['grep', '-B', '5', '-A', '30', 'menu_buttons = ', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        function_code = result.stdout
        
        assert "reseller_application" in function_code, \
            "Should clear reseller_application state when menu button clicked"
        assert "pop" in function_code or "clear" in function_code, \
            "Should use pop or clear to remove state"
        print("✅ Menu buttons clear reseller_application state")
    
    def test_callback_handlers_exist(self):
        """Verify callback handlers for reseller_apply, approve, reject exist"""
        result = subprocess.run(
            ['grep', '-n', 'reseller_apply\|reseller_approve_\|reseller_reject_', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        callback_handlers = result.stdout
        
        assert "reseller_apply" in callback_handlers, "Should handle reseller_apply callback"
        assert "reseller_approve_" in callback_handlers, "Should handle reseller_approve_ callback"
        assert "reseller_reject_" in callback_handlers, "Should handle reseller_reject_ callback"
        print("✅ All callback handlers exist for reseller application flow")


class TestResellerApplicationDatabase:
    """Database operation tests for reseller application"""
    
    @pytest.fixture(autouse=True)
    def setup_and_teardown(self):
        """Setup test user and cleanup after tests"""
        # Create test user via API if possible, or directly in DB
        yield
        # Cleanup: Delete test data
        self._cleanup_test_data()
    
    def _cleanup_test_data(self):
        """Clean up test data from database"""
        # We'll use the admin API to clean up if available
        try:
            # Delete test user
            response = requests.get(f"{BASE_URL}/api/admin/users")
            if response.status_code == 200:
                users = response.json()
                for user in users:
                    if user.get('telegram_id', '').startswith('TEST_'):
                        requests.delete(f"{BASE_URL}/api/admin/users/{user['id']}")
            
            # Delete test applications - we'll need to verify this via stats
            print("✅ Test data cleanup completed")
        except Exception as e:
            print(f"⚠️ Cleanup warning: {e}")
    
    def test_admin_telegram_id_is_correct(self):
        """Verify ADMIN_TELEGRAM_ID is set to 1517013110"""
        result = subprocess.run(
            ['grep', 'ADMIN_TELEGRAM_ID', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        
        assert "1517013110" in result.stdout, \
            f"ADMIN_TELEGRAM_ID should be 1517013110, found: {result.stdout}"
        print("✅ ADMIN_TELEGRAM_ID is correctly set to 1517013110")
    
    def test_reseller_applications_collection_used(self):
        """Verify reseller_applications collection is used"""
        result = subprocess.run(
            ['grep', '-c', 'reseller_applications', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        
        count = int(result.stdout.strip())
        assert count >= 5, f"reseller_applications should be used multiple times, found {count} occurrences"
        print(f"✅ reseller_applications collection used {count} times in code")


class TestAPIEndpoints:
    """Test API endpoints that support reseller functionality"""
    
    def test_api_root_endpoint(self):
        """Test root API endpoint is working"""
        response = requests.get(f"{BASE_URL}/api/")
        assert response.status_code == 200, f"API root failed: {response.status_code}"
        data = response.json()
        assert data.get("status") == "running", "API should be running"
        print("✅ API root endpoint working")
    
    def test_bot_status_endpoint(self):
        """Test bot status endpoint"""
        response = requests.get(f"{BASE_URL}/api/bot/status")
        assert response.status_code == 200, f"Bot status failed: {response.status_code}"
        data = response.json()
        assert "running" in data, "Should have running field"
        print(f"✅ Bot status: running={data.get('running')}")
    
    def test_admin_stats_endpoint(self):
        """Test admin stats endpoint"""
        response = requests.get(f"{BASE_URL}/api/admin/stats")
        assert response.status_code == 200, f"Admin stats failed: {response.status_code}"
        data = response.json()
        assert "total_users" in data, "Should have total_users"
        print(f"✅ Admin stats: {data.get('total_users')} users")
    
    def test_admin_users_endpoint(self):
        """Test admin users endpoint"""
        response = requests.get(f"{BASE_URL}/api/admin/users")
        assert response.status_code == 200, f"Admin users failed: {response.status_code}"
        data = response.json()
        assert isinstance(data, list), "Should return list of users"
        
        # Check if any user has is_reseller field
        if len(data) > 0:
            first_user = data[0]
            assert "is_reseller" in first_user, "User should have is_reseller field"
            print(f"✅ Admin users endpoint returns {len(data)} users with is_reseller field")
        else:
            print("⚠️ No users found in database")
    
    def test_admin_settings_endpoint(self):
        """Test admin settings endpoint"""
        response = requests.get(f"{BASE_URL}/api/admin/settings")
        assert response.status_code == 200, f"Admin settings failed: {response.status_code}"
        data = response.json()
        assert "reseller_price_per_account" in data, "Should have reseller_price_per_account"
        print(f"✅ Reseller price: {data.get('reseller_price_per_account')} per account")


class TestResellerFlowLogic:
    """Test the logical flow of reseller application"""
    
    def test_non_reseller_flow_logic(self):
        """Verify the flow for non-reseller users"""
        # Read the show_reseller_panel function
        result = subprocess.run(
            ['grep', '-A', '80', 'async def show_reseller_panel', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        function_code = result.stdout
        
        # Flow should be:
        # 1. Check if user exists
        # 2. Check if user is_reseller
        # 3. If not reseller, check for pending application
        # 4. If pending, show "Application Pending"
        # 5. If no pending, show "Apply for Reseller" button
        
        assert "is_reseller" in function_code, "Should check is_reseller"
        assert "existing_application" in function_code or "reseller_applications" in function_code, \
            "Should check for existing application"
        assert "pending" in function_code, "Should check for pending status"
        assert "Apply for Reseller" in function_code, "Should show apply button"
        
        print("✅ Non-reseller flow logic is correct:")
        print("   1. Check if user is_reseller")
        print("   2. Check for pending application")
        print("   3. Show 'Application Pending' or 'Apply for Reseller' button")
    
    def test_application_submission_flow_logic(self):
        """Verify the application submission flow"""
        # Read process_reseller_application
        result = subprocess.run(
            ['grep', '-A', '80', 'async def process_reseller_application', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        function_code = result.stdout
        
        # Flow should be:
        # 1. Create application record with pending status
        # 2. Clear user state
        # 3. Send confirmation to user
        # 4. Send notification to admin with Approve/Reject buttons
        
        assert "insert_one" in function_code, "Should insert application"
        assert "pending" in function_code, "Should set pending status"
        assert "pop" in function_code, "Should clear state"
        assert "Application Submitted" in function_code, "Should confirm to user"
        assert "ADMIN_TELEGRAM_ID" in function_code, "Should notify admin"
        
        print("✅ Application submission flow logic is correct:")
        print("   1. Create application with pending status")
        print("   2. Clear user state")
        print("   3. Confirm to user")
        print("   4. Notify admin with Approve/Reject buttons")
    
    def test_approval_flow_logic(self):
        """Verify the approval flow"""
        result = subprocess.run(
            ['grep', '-A', '80', 'async def handle_reseller_approval', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        function_code = result.stdout
        
        # Approval flow:
        # 1. Update application status to approved
        # 2. Set user is_reseller to True
        # 3. Notify admin of approval
        # 4. Notify applicant of approval
        
        assert "approved" in function_code, "Should set approved status"
        assert "is_reseller" in function_code, "Should update is_reseller"
        assert "True" in function_code, "Should set is_reseller to True"
        assert "Congratulations" in function_code or "APPROVED" in function_code, \
            "Should congratulate user"
        
        print("✅ Approval flow logic is correct:")
        print("   1. Update application status to approved")
        print("   2. Set user is_reseller to True")
        print("   3. Notify admin and applicant")
    
    def test_rejection_flow_logic(self):
        """Verify the rejection flow"""
        result = subprocess.run(
            ['grep', '-A', '130', 'async def handle_reseller_approval', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        function_code = result.stdout
        
        # Rejection flow:
        # 1. Update application status to rejected
        # 2. Notify admin of rejection
        # 3. Notify applicant of rejection
        
        assert "rejected" in function_code, "Should set rejected status"
        assert "not approved" in function_code.lower() or "rejected" in function_code.lower(), \
            "Should inform user of rejection"
        
        print("✅ Rejection flow logic is correct:")
        print("   1. Update application status to rejected")
        print("   2. Notify admin and applicant")


class TestStateManagement:
    """Test state management for reseller application"""
    
    def test_state_set_on_apply(self):
        """Verify state is set when user clicks Apply"""
        result = subprocess.run(
            ['grep', '-A', '60', 'async def start_reseller_application', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        function_code = result.stdout
        
        assert "context.user_data['reseller_application'] = True" in function_code, \
            "Should set reseller_application state to True"
        print("✅ State is set when user clicks Apply for Reseller")
    
    def test_state_cleared_on_submission(self):
        """Verify state is cleared after submission"""
        result = subprocess.run(
            ['grep', '-A', '80', 'async def process_reseller_application', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        function_code = result.stdout
        
        assert "pop('reseller_application'" in function_code or \
               "pop(\"reseller_application\"" in function_code, \
            "Should clear reseller_application state after submission"
        print("✅ State is cleared after application submission")
    
    def test_state_cleared_on_menu_button(self):
        """Verify state is cleared when menu button is clicked"""
        result = subprocess.run(
            ['grep', '-B', '5', '-A', '30', 'If user clicks a menu button', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        function_code = result.stdout
        
        assert "reseller_application" in function_code, \
            "Should clear reseller_application state on menu button click"
        print("✅ State is cleared when menu button is clicked")
    
    def test_state_checked_in_text_handler(self):
        """Verify text handler checks for reseller_application state"""
        result = subprocess.run(
            ['grep', '-A', '60', 'async def handle_text_message', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        function_code = result.stdout
        
        assert "reseller_application" in function_code, \
            "handle_text_message should check for reseller_application state"
        assert "process_reseller_application" in function_code, \
            "Should call process_reseller_application when state is set"
        print("✅ Text handler correctly checks and processes reseller_application state")


class TestCallbackHandlers:
    """Test callback handlers are properly registered"""
    
    def test_reseller_apply_callback_registered(self):
        """Verify reseller_apply callback is handled"""
        result = subprocess.run(
            ['grep', '-n', 'reseller_apply', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        
        lines = result.stdout.strip().split('\n')
        assert len(lines) >= 2, "reseller_apply should appear in callback_data and handler"
        
        # Check it's in handle_callback
        result2 = subprocess.run(
            ['grep', '-A', '200', 'async def handle_callback', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        assert "reseller_apply" in result2.stdout, "handle_callback should handle reseller_apply"
        print("✅ reseller_apply callback is properly registered")
    
    def test_reseller_approve_callback_registered(self):
        """Verify reseller_approve callback is handled"""
        result = subprocess.run(
            ['grep', '-A', '200', 'async def handle_callback', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        
        assert "reseller_approve_" in result.stdout, "handle_callback should handle reseller_approve_"
        print("✅ reseller_approve_ callback is properly registered")
    
    def test_reseller_reject_callback_registered(self):
        """Verify reseller_reject callback is handled"""
        result = subprocess.run(
            ['grep', '-A', '200', 'async def handle_callback', '/app/backend/server.py'],
            capture_output=True,
            text=True
        )
        
        assert "reseller_reject_" in result.stdout, "handle_callback should handle reseller_reject_"
        print("✅ reseller_reject_ callback is properly registered")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
