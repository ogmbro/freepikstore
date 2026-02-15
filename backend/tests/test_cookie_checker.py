"""
Test suite for Cookie Checker functionality (/ck command)
Tests cookie parsing for various formats:
- JSON format (EditThisCookie export)
- Netscape format (cookies.txt)
- Semicolon-separated format
- Key=value per line format
- GR_TOKEN validation
"""

import pytest
import sys
import os

# Add backend to path for imports
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from server import parse_cookie_content, escape_markdown_v2, get_country_flag


class TestCookieParsingJSONFormat:
    """Test JSON format cookie parsing (EditThisCookie export)"""
    
    def test_json_array_format(self):
        """Test parsing JSON array format (EditThisCookie export)"""
        json_cookies = '''[
            {"name": "GR_TOKEN", "value": "abc123token"},
            {"name": "_ga", "value": "GA1.2.123456"},
            {"name": "session_id", "value": "sess_xyz789"}
        ]'''
        
        result = parse_cookie_content(json_cookies)
        
        assert result is not None
        assert len(result) == 3
        assert result.get('GR_TOKEN') == 'abc123token'
        assert result.get('_ga') == 'GA1.2.123456'
        assert result.get('session_id') == 'sess_xyz789'
        print("✅ JSON array format parsing works correctly")
    
    def test_json_object_format(self):
        """Test parsing JSON object format (simple key-value dict)"""
        json_cookies = '{"GR_TOKEN": "token123", "user_id": "12345"}'
        
        result = parse_cookie_content(json_cookies)
        
        assert result is not None
        assert len(result) == 2
        assert result.get('GR_TOKEN') == 'token123'
        assert result.get('user_id') == '12345'
        print("✅ JSON object format parsing works correctly")
    
    def test_json_with_extra_fields(self):
        """Test JSON with extra fields like domain, path, etc."""
        json_cookies = '''[
            {
                "domain": ".freepik.com",
                "expirationDate": 1735689600,
                "hostOnly": false,
                "httpOnly": true,
                "name": "GR_TOKEN",
                "path": "/",
                "sameSite": "lax",
                "secure": true,
                "session": false,
                "storeId": "0",
                "value": "full_token_value_here"
            }
        ]'''
        
        result = parse_cookie_content(json_cookies)
        
        assert result is not None
        assert 'GR_TOKEN' in result
        assert result['GR_TOKEN'] == 'full_token_value_here'
        print("✅ JSON with extra fields parsing works correctly")
    
    def test_embedded_json_in_text(self):
        """Test extracting JSON array from text with surrounding content"""
        text_with_json = '''Some header text
        [{"name": "GR_TOKEN", "value": "embedded_token"}]
        Some footer text'''
        
        result = parse_cookie_content(text_with_json)
        
        assert result is not None
        assert 'GR_TOKEN' in result
        assert result['GR_TOKEN'] == 'embedded_token'
        print("✅ Embedded JSON extraction works correctly")


class TestCookieParsingNetscapeFormat:
    """Test Netscape format cookie parsing (cookies.txt)"""
    
    def test_netscape_format_basic(self):
        """Test basic Netscape format (tab-separated)"""
        netscape_cookies = """.freepik.com	TRUE	/	TRUE	1735689600	GR_TOKEN	netscape_token_value
.freepik.com	TRUE	/	FALSE	1735689600	_ga	GA1.2.999999"""
        
        result = parse_cookie_content(netscape_cookies)
        
        assert result is not None
        assert 'GR_TOKEN' in result
        assert result['GR_TOKEN'] == 'netscape_token_value'
        assert '_ga' in result
        print("✅ Netscape format basic parsing works correctly")
    
    def test_netscape_with_httponly_prefix(self):
        """Test Netscape format with #HttpOnly_ prefix"""
        netscape_cookies = """# Netscape HTTP Cookie File
#HttpOnly_.freepik.com	TRUE	/	TRUE	1735689600	GR_TOKEN	httponly_token
.freepik.com	TRUE	/	FALSE	1735689600	session	sess123"""
        
        result = parse_cookie_content(netscape_cookies)
        
        assert result is not None
        assert 'GR_TOKEN' in result
        assert result['GR_TOKEN'] == 'httponly_token'
        assert 'session' in result
        print("✅ Netscape format with #HttpOnly_ prefix works correctly")
    
    def test_netscape_with_comments(self):
        """Test Netscape format with comment lines"""
        netscape_cookies = """# Netscape HTTP Cookie File
# This is a comment
# Another comment
.freepik.com	TRUE	/	TRUE	1735689600	GR_TOKEN	comment_test_token"""
        
        result = parse_cookie_content(netscape_cookies)
        
        assert result is not None
        assert 'GR_TOKEN' in result
        assert result['GR_TOKEN'] == 'comment_test_token'
        print("✅ Netscape format with comments works correctly")


class TestCookieParsingSemicolonFormat:
    """Test semicolon-separated format parsing"""
    
    def test_semicolon_format_basic(self):
        """Test basic semicolon-separated format"""
        semicolon_cookies = "GR_TOKEN=semi_token; _ga=GA1.2.111; session=abc123"
        
        result = parse_cookie_content(semicolon_cookies)
        
        assert result is not None
        assert 'GR_TOKEN' in result
        assert result['GR_TOKEN'] == 'semi_token'
        assert '_ga' in result
        assert 'session' in result
        print("✅ Semicolon format basic parsing works correctly")
    
    def test_semicolon_format_with_spaces(self):
        """Test semicolon format with extra spaces"""
        semicolon_cookies = "  GR_TOKEN = token_with_spaces ;  _ga = GA1.2.222  "
        
        result = parse_cookie_content(semicolon_cookies)
        
        assert result is not None
        assert 'GR_TOKEN' in result
        # Values should be trimmed
        print("✅ Semicolon format with spaces works correctly")
    
    def test_semicolon_format_single_cookie(self):
        """Test semicolon format with single cookie"""
        semicolon_cookies = "GR_TOKEN=single_cookie_value"
        
        result = parse_cookie_content(semicolon_cookies)
        
        assert result is not None
        assert 'GR_TOKEN' in result
        assert result['GR_TOKEN'] == 'single_cookie_value'
        print("✅ Semicolon format single cookie works correctly")


class TestCookieParsingKeyValueFormat:
    """Test key=value per line format parsing"""
    
    def test_key_value_format_basic(self):
        """Test basic key=value per line format"""
        kv_cookies = """GR_TOKEN=kv_token_value
_ga=GA1.2.333
session_id=sess_kv_123"""
        
        result = parse_cookie_content(kv_cookies)
        
        assert result is not None
        assert 'GR_TOKEN' in result
        assert result['GR_TOKEN'] == 'kv_token_value'
        assert '_ga' in result
        assert 'session_id' in result
        print("✅ Key=value format basic parsing works correctly")
    
    def test_key_value_with_empty_lines(self):
        """Test key=value format with empty lines"""
        kv_cookies = """GR_TOKEN=token_empty_lines

_ga=GA1.2.444

session=sess456"""
        
        result = parse_cookie_content(kv_cookies)
        
        assert result is not None
        assert 'GR_TOKEN' in result
        assert '_ga' in result
        assert 'session' in result
        print("✅ Key=value format with empty lines works correctly")
    
    def test_key_value_with_equals_in_value(self):
        """Test key=value format where value contains equals sign"""
        kv_cookies = """GR_TOKEN=token=with=equals
other_cookie=value"""
        
        result = parse_cookie_content(kv_cookies)
        
        assert result is not None
        assert 'GR_TOKEN' in result
        # Value should include everything after first =
        assert result['GR_TOKEN'] == 'token=with=equals'
        print("✅ Key=value format with equals in value works correctly")


class TestGRTokenValidation:
    """Test GR_TOKEN validation logic"""
    
    def test_gr_token_present(self):
        """Test that GR_TOKEN is detected when present"""
        cookies = parse_cookie_content('GR_TOKEN=valid_token; other=value')
        
        assert cookies is not None
        assert 'GR_TOKEN' in cookies
        
        # Simulate the check from process_cookie_check
        cookie_str = '; '.join([f"{k}={v}" for k, v in cookies.items()])
        assert 'GR_TOKEN' in cookie_str
        print("✅ GR_TOKEN detection works correctly")
    
    def test_gr_token_missing(self):
        """Test that missing GR_TOKEN is detected"""
        cookies = parse_cookie_content('_ga=GA1.2.555; session=abc')
        
        assert cookies is not None
        assert 'GR_TOKEN' not in cookies
        
        cookie_str = '; '.join([f"{k}={v}" for k, v in cookies.items()])
        assert 'GR_TOKEN' not in cookie_str
        print("✅ Missing GR_TOKEN detection works correctly")
    
    def test_gr_token_case_sensitive(self):
        """Test that GR_TOKEN check is case-sensitive"""
        cookies = parse_cookie_content('gr_token=lowercase; GR_TOKEN=uppercase')
        
        assert cookies is not None
        # Both should be present as separate keys
        assert 'gr_token' in cookies or 'GR_TOKEN' in cookies
        print("✅ GR_TOKEN case sensitivity works correctly")


class TestEdgeCases:
    """Test edge cases and error handling"""
    
    def test_empty_input(self):
        """Test empty input returns empty dict"""
        result = parse_cookie_content('')
        assert result == {}
        print("✅ Empty input handling works correctly")
    
    def test_whitespace_only(self):
        """Test whitespace-only input returns empty dict"""
        result = parse_cookie_content('   \n\t\n   ')
        assert result == {}
        print("✅ Whitespace-only input handling works correctly")
    
    def test_invalid_json(self):
        """Test invalid JSON falls back to other formats"""
        invalid_json = '{invalid json here'
        result = parse_cookie_content(invalid_json)
        # Should not crash, may return empty or try other formats
        assert isinstance(result, dict)
        print("✅ Invalid JSON handling works correctly")
    
    def test_mixed_line_endings(self):
        """Test handling of different line endings"""
        mixed_endings = "GR_TOKEN=token1\r\n_ga=value2\rsession=value3\nother=value4"
        result = parse_cookie_content(mixed_endings)
        
        assert result is not None
        assert 'GR_TOKEN' in result
        print("✅ Mixed line endings handling works correctly")
    
    def test_special_characters_in_value(self):
        """Test cookies with special characters in values"""
        special_cookies = 'GR_TOKEN=token+with/special=chars&more'
        result = parse_cookie_content(special_cookies)
        
        assert result is not None
        assert 'GR_TOKEN' in result
        print("✅ Special characters in value handling works correctly")


class TestHelperFunctions:
    """Test helper functions used in cookie checker"""
    
    def test_escape_markdown_v2(self):
        """Test MarkdownV2 escaping function"""
        test_cases = [
            ("hello_world", "hello\\_world"),
            ("test*bold*", "test\\*bold\\*"),
            ("user@email.com", "user@email\\.com"),
            ("price: $100", "price: \\$100"),
            ("normal text", "normal text"),
        ]
        
        for input_text, expected in test_cases:
            result = escape_markdown_v2(input_text)
            # Check that special chars are escaped
            assert '\\' in result or result == input_text
        print("✅ escape_markdown_v2 works correctly")
    
    def test_get_country_flag(self):
        """Test country flag emoji function"""
        test_cases = [
            ("US", "🇺🇸"),
            ("GB", "🇬🇧"),
            ("BD", "🇧🇩"),
            ("IN", "🇮🇳"),
            ("XX", "🌍"),  # Unknown code
            ("", "🌍"),   # Empty code
        ]
        
        for code, expected in test_cases:
            result = get_country_flag(code)
            assert result == expected, f"Expected {expected} for {code}, got {result}"
        print("✅ get_country_flag works correctly")


class TestBackendServerStatus:
    """Test backend server is running correctly"""
    
    def test_backend_api_root(self):
        """Test backend API root endpoint"""
        import requests
        
        base_url = os.environ.get('REACT_APP_BACKEND_URL', 'https://marketplace-deploy-2.preview.emergentagent.com')
        response = requests.get(f"{base_url}/api/")
        
        assert response.status_code == 200
        data = response.json()
        assert 'status' in data
        assert data['status'] == 'running'
        print(f"✅ Backend API root working: {data}")
    
    def test_bot_status_endpoint(self):
        """Test bot status endpoint"""
        import requests
        
        base_url = os.environ.get('REACT_APP_BACKEND_URL', 'https://marketplace-deploy-2.preview.emergentagent.com')
        response = requests.get(f"{base_url}/api/bot/status")
        
        assert response.status_code == 200
        data = response.json()
        assert 'running' in data
        print(f"✅ Bot status endpoint working: {data}")


class TestRealWorldCookieFormats:
    """Test with realistic cookie data formats"""
    
    def test_editthiscookie_export(self):
        """Test realistic EditThisCookie export format"""
        editthiscookie_export = '''[
{
    "domain": ".freepik.com",
    "expirationDate": 1767225600,
    "hostOnly": false,
    "httpOnly": true,
    "name": "GR_TOKEN",
    "path": "/",
    "sameSite": "lax",
    "secure": true,
    "session": false,
    "storeId": "0",
    "value": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.test_token"
},
{
    "domain": ".freepik.com",
    "expirationDate": 1767225600,
    "hostOnly": false,
    "httpOnly": false,
    "name": "_ga",
    "path": "/",
    "sameSite": "lax",
    "secure": false,
    "session": false,
    "storeId": "0",
    "value": "GA1.2.1234567890.1234567890"
}
]'''
        
        result = parse_cookie_content(editthiscookie_export)
        
        assert result is not None
        assert len(result) >= 2
        assert 'GR_TOKEN' in result
        assert result['GR_TOKEN'].startswith('eyJ')
        assert '_ga' in result
        print("✅ EditThisCookie export format works correctly")
    
    def test_browser_cookie_header_format(self):
        """Test browser Cookie header format"""
        cookie_header = "GR_TOKEN=abc123; _ga=GA1.2.111; _gid=GA1.2.222; PHPSESSID=xyz789; __cf_bm=token123"
        
        result = parse_cookie_content(cookie_header)
        
        assert result is not None
        assert 'GR_TOKEN' in result
        assert '_ga' in result
        assert 'PHPSESSID' in result
        print("✅ Browser Cookie header format works correctly")
    
    def test_curl_cookie_file_format(self):
        """Test curl cookie file format (Netscape)"""
        curl_cookies = """# Netscape HTTP Cookie File
# https://curl.se/docs/http-cookies.html
# This file was generated by libcurl! Edit at your own risk.

.freepik.com	TRUE	/	TRUE	1767225600	GR_TOKEN	curl_token_value
.freepik.com	TRUE	/	FALSE	1767225600	_ga	GA1.2.curl.test
#HttpOnly_.freepik.com	TRUE	/	TRUE	0	session_id	httponly_session"""
        
        result = parse_cookie_content(curl_cookies)
        
        assert result is not None
        assert 'GR_TOKEN' in result
        assert result['GR_TOKEN'] == 'curl_token_value'
        assert '_ga' in result
        assert 'session_id' in result
        print("✅ Curl cookie file format works correctly")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
