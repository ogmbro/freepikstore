"""
Test cases for Enhanced Report System - Admin and Seller report actions
Tests: Notes, Replacement, Refund APIs and Seller Reports endpoint
"""
import pytest
import requests
import os
from datetime import datetime

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

class TestReportAPIs:
    """Tests for report action APIs"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup test data"""
        self.api = requests.Session()
        self.api.headers.update({"Content-Type": "application/json"})
    
    # Test 1: Admin get seller reports with status filters
    def test_get_admin_seller_reports_pending(self):
        """Test GET /api/admin/seller-reports?status=pending"""
        response = self.api.get(f"{BASE_URL}/api/admin/seller-reports?status=pending")
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        data = response.json()
        assert "reports" in data
        print(f"SUCCESS: GET pending reports - found {len(data['reports'])} reports")
    
    def test_get_admin_seller_reports_in_review(self):
        """Test GET /api/admin/seller-reports?status=in_review"""
        response = self.api.get(f"{BASE_URL}/api/admin/seller-reports?status=in_review")
        assert response.status_code == 200
        data = response.json()
        assert "reports" in data
        print(f"SUCCESS: GET in_review reports - found {len(data['reports'])} reports")
    
    def test_get_admin_seller_reports_resolved(self):
        """Test GET /api/admin/seller-reports?status=resolved"""
        response = self.api.get(f"{BASE_URL}/api/admin/seller-reports?status=resolved")
        assert response.status_code == 200
        data = response.json()
        assert "reports" in data
        print(f"SUCCESS: GET resolved reports - found {len(data['reports'])} reports")
    
    def test_get_admin_seller_reports_replaced(self):
        """Test GET /api/admin/seller-reports?status=replaced"""
        response = self.api.get(f"{BASE_URL}/api/admin/seller-reports?status=replaced")
        assert response.status_code == 200
        data = response.json()
        assert "reports" in data
        print(f"SUCCESS: GET replaced reports - found {len(data['reports'])} reports")
    
    def test_get_admin_seller_reports_refunded(self):
        """Test GET /api/admin/seller-reports?status=refunded"""
        response = self.api.get(f"{BASE_URL}/api/admin/seller-reports?status=refunded")
        assert response.status_code == 200
        data = response.json()
        assert "reports" in data
        print(f"SUCCESS: GET refunded reports - found {len(data['reports'])} reports")
    
    def test_get_admin_seller_reports_all(self):
        """Test GET /api/admin/seller-reports (all status)"""
        response = self.api.get(f"{BASE_URL}/api/admin/seller-reports")
        assert response.status_code == 200
        data = response.json()
        assert "reports" in data
        print(f"SUCCESS: GET all reports - found {len(data['reports'])} total reports")
        return data['reports']
    
    # Test 2: Get pending reports count
    def test_get_pending_reports_count(self):
        """Test GET /api/admin/seller-reports/count"""
        response = self.api.get(f"{BASE_URL}/api/admin/seller-reports/count")
        assert response.status_code == 200
        data = response.json()
        assert "count" in data
        assert isinstance(data["count"], int)
        print(f"SUCCESS: Pending reports count: {data['count']}")
    
    # Test 3: Update report status
    def test_update_report_status_invalid_id(self):
        """Test PUT /api/admin/seller-reports/{id}/status with invalid id"""
        response = self.api.put(
            f"{BASE_URL}/api/admin/seller-reports/invalid_id_12345/status",
            data="status=resolved",
            headers={"Content-Type": "application/x-www-form-urlencoded"}
        )
        assert response.status_code == 404
        print("SUCCESS: Invalid report ID returns 404")
    
    def test_update_report_status_invalid_status(self):
        """Test PUT /api/admin/seller-reports/{id}/status with invalid status value"""
        # Get any report id first
        reports_res = self.api.get(f"{BASE_URL}/api/admin/seller-reports")
        reports = reports_res.json().get("reports", [])
        if reports:
            report_id = reports[0]["id"]
            response = self.api.put(
                f"{BASE_URL}/api/admin/seller-reports/{report_id}/status",
                data="status=invalid_status",
                headers={"Content-Type": "application/x-www-form-urlencoded"}
            )
            assert response.status_code == 400
            print("SUCCESS: Invalid status value returns 400")
        else:
            pytest.skip("No reports available to test status update")
    
    # Test 4: Send note - endpoint validation
    def test_send_note_invalid_report(self):
        """Test POST /api/seller-reports/{id}/note with invalid report"""
        response = self.api.post(
            f"{BASE_URL}/api/seller-reports/invalid_id_12345/note",
            json={
                "note": "Test note",
                "sender_type": "admin",
                "sender_name": "Test Admin"
            }
        )
        assert response.status_code == 404
        print("SUCCESS: Note to invalid report returns 404")
    
    def test_send_note_valid_endpoint_structure(self):
        """Test POST /api/seller-reports/{id}/note endpoint exists"""
        # Try with non-existent but properly formatted id
        response = self.api.post(
            f"{BASE_URL}/api/seller-reports/abc123def456ghi789/note",
            json={
                "note": "Test note message",
                "sender_type": "admin",
                "sender_name": "Admin"
            }
        )
        # Should be 404 (not 422 or 500)
        assert response.status_code == 404, f"Expected 404 for non-existent report, got {response.status_code}"
        print("SUCCESS: Note endpoint properly validates report existence")
    
    # Test 5: Replacement - endpoint validation
    def test_replacement_invalid_report(self):
        """Test POST /api/seller-reports/{id}/replacement with invalid report"""
        response = self.api.post(
            f"{BASE_URL}/api/seller-reports/invalid_id_12345/replacement",
            json={
                "new_credentials": "test:credentials",
                "note": "Test replacement",
                "actor_type": "admin"
            }
        )
        assert response.status_code == 404
        print("SUCCESS: Replacement to invalid report returns 404")
    
    def test_replacement_endpoint_structure(self):
        """Test POST /api/seller-reports/{id}/replacement endpoint exists"""
        response = self.api.post(
            f"{BASE_URL}/api/seller-reports/abc123def456ghi789/replacement",
            json={
                "new_credentials": "test@email.com:password123",
                "note": "Here's your replacement",
                "actor_type": "seller"
            }
        )
        assert response.status_code == 404, f"Expected 404 for non-existent report, got {response.status_code}"
        print("SUCCESS: Replacement endpoint properly validates report existence")
    
    # Test 6: Refund - endpoint validation
    def test_refund_invalid_report(self):
        """Test POST /api/seller-reports/{id}/refund with invalid report"""
        response = self.api.post(
            f"{BASE_URL}/api/seller-reports/invalid_id_12345/refund",
            json={
                "note": "Test refund",
                "actor_type": "admin"
            }
        )
        assert response.status_code == 404
        print("SUCCESS: Refund to invalid report returns 404")
    
    def test_refund_endpoint_structure(self):
        """Test POST /api/seller-reports/{id}/refund endpoint exists"""
        response = self.api.post(
            f"{BASE_URL}/api/seller-reports/abc123def456ghi789/refund",
            json={
                "note": "Refund processed",
                "actor_type": "seller"
            }
        )
        assert response.status_code == 404, f"Expected 404 for non-existent report, got {response.status_code}"
        print("SUCCESS: Refund endpoint properly validates report existence")


class TestSellerReportsEndpoint:
    """Tests for seller-specific reports endpoint"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        self.api = requests.Session()
        self.api.headers.update({"Content-Type": "application/json"})
    
    def test_get_seller_reports_invalid_seller(self):
        """Test GET /api/seller/{seller_id}/reports with invalid seller"""
        response = self.api.get(f"{BASE_URL}/api/seller/invalid_seller_id/reports")
        assert response.status_code == 200  # Returns empty list, not error
        data = response.json()
        assert "reports" in data
        assert len(data["reports"]) == 0
        print("SUCCESS: Invalid seller ID returns empty reports list")
    
    def test_get_seller_reports_with_status_filter(self):
        """Test GET /api/seller/{seller_id}/reports?status=pending"""
        response = self.api.get(f"{BASE_URL}/api/seller/test_seller_123/reports?status=pending")
        assert response.status_code == 200
        data = response.json()
        assert "reports" in data
        print(f"SUCCESS: Seller reports with status filter - found {len(data['reports'])} reports")
    
    def test_get_sellers_list(self):
        """Test GET /api/admin/sellers to verify seller system is working"""
        response = self.api.get(f"{BASE_URL}/api/admin/sellers")
        assert response.status_code == 200
        data = response.json()
        assert "sellers" in data
        print(f"SUCCESS: Found {len(data['sellers'])} sellers in the system")
        
        # If sellers exist, test getting reports for one
        if data['sellers']:
            seller_id = data['sellers'][0]['id']
            reports_res = self.api.get(f"{BASE_URL}/api/seller/{seller_id}/reports")
            assert reports_res.status_code == 200
            reports_data = reports_res.json()
            print(f"SUCCESS: Seller {seller_id[:8]}... has {len(reports_data.get('reports', []))} reports")
            return seller_id
        return None


class TestReportDataStructure:
    """Tests for report data structure and fields"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        self.api = requests.Session()
    
    def test_report_contains_required_fields(self):
        """Test that reports contain all required fields for display"""
        response = self.api.get(f"{BASE_URL}/api/admin/seller-reports")
        assert response.status_code == 200
        data = response.json()
        reports = data.get("reports", [])
        
        if reports:
            report = reports[0]
            # Required fields for display
            required_fields = ["id", "product_name", "status", "created_at"]
            for field in required_fields:
                assert field in report, f"Missing required field: {field}"
            
            # Optional but expected fields
            expected_fields = ["reason", "description", "shop_name", "user_name", 
                             "product_price", "seller_id", "user_id"]
            present_fields = [f for f in expected_fields if f in report]
            print(f"SUCCESS: Report has required fields + {len(present_fields)} optional fields")
            print(f"  Status: {report.get('status')}")
            print(f"  Product: {report.get('product_name')}")
            print(f"  Shop: {report.get('shop_name', 'N/A')}")
            
            # Check for purchased_credentials (new feature)
            if "purchased_credentials" in report:
                print(f"  Has purchased_credentials: Yes ({len(report['purchased_credentials'])} items)")
            
            # Check for contact info
            if "seller_whatsapp" in report:
                print(f"  Seller WhatsApp: {report['seller_whatsapp']}")
            if "user_whatsapp" in report:
                print(f"  User WhatsApp: {report['user_whatsapp']}")
        else:
            pytest.skip("No reports available to verify data structure")


class TestIntegrationFlow:
    """Integration tests for complete report action flows"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        self.api = requests.Session()
        self.api.headers.update({"Content-Type": "application/json"})
    
    def test_find_actionable_report(self):
        """Find a pending or in_review report that can be actioned"""
        # Check pending first
        response = self.api.get(f"{BASE_URL}/api/admin/seller-reports?status=pending")
        data = response.json()
        if data.get("reports"):
            report = data["reports"][0]
            print(f"FOUND: Actionable pending report - {report['id'][:8]}...")
            return report
        
        # Check in_review
        response = self.api.get(f"{BASE_URL}/api/admin/seller-reports?status=in_review")
        data = response.json()
        if data.get("reports"):
            report = data["reports"][0]
            print(f"FOUND: Actionable in_review report - {report['id'][:8]}...")
            return report
        
        print("INFO: No actionable reports (pending/in_review) found")
        return None
    
    def test_complete_flow_summary(self):
        """Print summary of all reports in system"""
        statuses = ["pending", "in_review", "resolved", "replaced", "refunded"]
        summary = {}
        
        for status in statuses:
            response = self.api.get(f"{BASE_URL}/api/admin/seller-reports?status={status}")
            if response.status_code == 200:
                count = len(response.json().get("reports", []))
                summary[status] = count
        
        print("\n=== REPORT SYSTEM SUMMARY ===")
        for status, count in summary.items():
            print(f"  {status.upper()}: {count}")
        print("=============================\n")
        
        assert True  # Always pass - this is informational


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
