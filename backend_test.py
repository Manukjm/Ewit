#!/usr/bin/env python3
"""
Comprehensive Backend API Tests for Virtual Computer Control System
Tests all endpoints including gesture logging, voice commands, virtual actions, and WebSocket
"""

import asyncio
import json
import requests
import websockets
import os
from datetime import datetime
from dotenv import load_dotenv

# Load environment variables
load_dotenv('/app/frontend/.env')
BACKEND_URL = os.getenv('REACT_APP_BACKEND_URL', 'http://localhost:8001')
API_BASE = f"{BACKEND_URL}/api"

class VirtualControlTester:
    def __init__(self):
        self.session = requests.Session()
        self.test_results = []
        self.session_id = "test_session_" + str(int(datetime.now().timestamp()))
        
    def log_result(self, test_name, success, message, details=None):
        """Log test results"""
        result = {
            'test': test_name,
            'success': success,
            'message': message,
            'details': details,
            'timestamp': datetime.now().isoformat()
        }
        self.test_results.append(result)
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status}: {test_name} - {message}")
        if details and not success:
            print(f"   Details: {details}")
    
    def test_health_check(self):
        """Test GET /api/ - Basic health check"""
        try:
            response = self.session.get(f"{API_BASE}/")
            if response.status_code == 200:
                data = response.json()
                if "message" in data and "Virtual Computer Control API" in data["message"]:
                    self.log_result("Health Check", True, "API is responding correctly")
                    return True
                else:
                    self.log_result("Health Check", False, "Unexpected response format", data)
                    return False
            else:
                self.log_result("Health Check", False, f"HTTP {response.status_code}", response.text)
                return False
        except Exception as e:
            self.log_result("Health Check", False, "Connection failed", str(e))
            return False
    
    def test_gesture_logging(self):
        """Test POST /api/gesture - Log hand gesture events"""
        test_gestures = [
            {
                "gesture_type": "pointing",
                "confidence": 0.95,
                "coordinates": {"x": 100, "y": 200}
            },
            {
                "gesture_type": "fist",
                "confidence": 0.87,
                "coordinates": {"x": 150, "y": 250}
            },
            {
                "gesture_type": "peace",
                "confidence": 0.92,
                "coordinates": {"x": 200, "y": 300}
            },
            {
                "gesture_type": "thumbs_up",
                "confidence": 0.89,
                "coordinates": {"x": 250, "y": 350}
            },
            {
                "gesture_type": "open_hand",
                "confidence": 0.94,
                "coordinates": {"x": 300, "y": 400}
            }
        ]
        
        success_count = 0
        for i, gesture in enumerate(test_gestures):
            try:
                response = self.session.post(f"{API_BASE}/gesture", json=gesture)
                if response.status_code == 200:
                    data = response.json()
                    if data.get("status") == "logged" and data.get("gesture") == gesture["gesture_type"]:
                        success_count += 1
                    else:
                        self.log_result(f"Gesture Logging {i+1}", False, "Unexpected response format", data)
                else:
                    self.log_result(f"Gesture Logging {i+1}", False, f"HTTP {response.status_code}", response.text)
            except Exception as e:
                self.log_result(f"Gesture Logging {i+1}", False, "Request failed", str(e))
        
        if success_count == len(test_gestures):
            self.log_result("Gesture Logging", True, f"All {len(test_gestures)} gestures logged successfully")
            return True
        else:
            self.log_result("Gesture Logging", False, f"Only {success_count}/{len(test_gestures)} gestures logged")
            return False
    
    def test_voice_commands(self):
        """Test POST /api/voice - Process voice commands through Gemini AI"""
        test_commands = [
            "Open calculator",
            "Play music",
            "Show desktop",
            "Take screenshot",
            "Close application"
        ]
        
        success_count = 0
        for i, command in enumerate(test_commands):
            try:
                payload = {
                    "command": command,
                    "session_id": self.session_id
                }
                response = self.session.post(f"{API_BASE}/voice", json=payload)
                if response.status_code == 200:
                    data = response.json()
                    if "response" in data and "session_id" in data and "timestamp" in data:
                        if data["session_id"] == self.session_id:
                            success_count += 1
                        else:
                            self.log_result(f"Voice Command {i+1}", False, "Session ID mismatch", data)
                    else:
                        self.log_result(f"Voice Command {i+1}", False, "Missing required fields", data)
                else:
                    self.log_result(f"Voice Command {i+1}", False, f"HTTP {response.status_code}", response.text)
            except Exception as e:
                self.log_result(f"Voice Command {i+1}", False, "Request failed", str(e))
        
        if success_count == len(test_commands):
            self.log_result("Voice Commands", True, f"All {len(test_commands)} voice commands processed successfully")
            return True
        else:
            self.log_result("Voice Commands", False, f"Only {success_count}/{len(test_commands)} commands processed")
            return False
    
    def test_virtual_actions(self):
        """Test POST /api/virtual-action - Execute virtual computer actions"""
        test_actions = [
            {
                "action_type": "click",
                "source": "gesture",
                "parameters": {"x": 100, "y": 200}
            },
            {
                "action_type": "open_app",
                "source": "voice",
                "parameters": {"app_name": "Calculator"}
            },
            {
                "action_type": "navigate",
                "source": "gesture",
                "parameters": {"direction": "up"}
            },
            {
                "action_type": "scroll",
                "source": "voice",
                "parameters": {"direction": "down"}
            }
        ]
        
        success_count = 0
        for i, action in enumerate(test_actions):
            try:
                response = self.session.post(f"{API_BASE}/virtual-action", json=action)
                if response.status_code == 200:
                    data = response.json()
                    if data.get("status") == "executed" and data.get("action") == action["action_type"]:
                        if "result" in data:
                            success_count += 1
                        else:
                            self.log_result(f"Virtual Action {i+1}", False, "Missing result field", data)
                    else:
                        self.log_result(f"Virtual Action {i+1}", False, "Unexpected response format", data)
                else:
                    self.log_result(f"Virtual Action {i+1}", False, f"HTTP {response.status_code}", response.text)
            except Exception as e:
                self.log_result(f"Virtual Action {i+1}", False, "Request failed", str(e))
        
        if success_count == len(test_actions):
            self.log_result("Virtual Actions", True, f"All {len(test_actions)} virtual actions executed successfully")
            return True
        else:
            self.log_result("Virtual Actions", False, f"Only {success_count}/{len(test_actions)} actions executed")
            return False
    
    def test_get_gestures(self):
        """Test GET /api/gestures - Get recent gesture events"""
        try:
            response = self.session.get(f"{API_BASE}/gestures")
            if response.status_code == 200:
                data = response.json()
                if isinstance(data, list):
                    if len(data) > 0:
                        # Check if gestures have required fields
                        sample_gesture = data[0]
                        required_fields = ["id", "gesture_type", "confidence", "timestamp"]
                        if all(field in sample_gesture for field in required_fields):
                            self.log_result("Get Gestures", True, f"Retrieved {len(data)} gesture events")
                            return True
                        else:
                            self.log_result("Get Gestures", False, "Missing required fields in gesture data", sample_gesture)
                            return False
                    else:
                        self.log_result("Get Gestures", True, "No gestures found (empty list)")
                        return True
                else:
                    self.log_result("Get Gestures", False, "Response is not a list", data)
                    return False
            else:
                self.log_result("Get Gestures", False, f"HTTP {response.status_code}", response.text)
                return False
        except Exception as e:
            self.log_result("Get Gestures", False, "Request failed", str(e))
            return False
    
    def test_get_virtual_actions(self):
        """Test GET /api/virtual-actions - Get recent virtual actions"""
        try:
            response = self.session.get(f"{API_BASE}/virtual-actions")
            if response.status_code == 200:
                data = response.json()
                if isinstance(data, list):
                    if len(data) > 0:
                        # Check if actions have required fields
                        sample_action = data[0]
                        required_fields = ["id", "action_type", "source", "timestamp"]
                        if all(field in sample_action for field in required_fields):
                            self.log_result("Get Virtual Actions", True, f"Retrieved {len(data)} virtual actions")
                            return True
                        else:
                            self.log_result("Get Virtual Actions", False, "Missing required fields in action data", sample_action)
                            return False
                    else:
                        self.log_result("Get Virtual Actions", True, "No virtual actions found (empty list)")
                        return True
                else:
                    self.log_result("Get Virtual Actions", False, "Response is not a list", data)
                    return False
            else:
                self.log_result("Get Virtual Actions", False, f"HTTP {response.status_code}", response.text)
                return False
        except Exception as e:
            self.log_result("Get Virtual Actions", False, "Request failed", str(e))
            return False
    
    async def test_websocket(self):
        """Test WebSocket /api/ws - Real-time gesture and voice coordination"""
        try:
            ws_url = f"{BACKEND_URL.replace('https://', 'wss://').replace('http://', 'ws://')}/api/ws"
            
            async with websockets.connect(ws_url) as websocket:
                # Test gesture message
                gesture_message = {
                    "type": "gesture",
                    "gesture_type": "pointing",
                    "confidence": 0.95,
                    "coordinates": {"x": 100, "y": 200}
                }
                
                await websocket.send(json.dumps(gesture_message))
                response = await asyncio.wait_for(websocket.recv(), timeout=10)
                response_data = json.loads(response)
                
                if (response_data.get("type") == "gesture_logged" and 
                    response_data.get("gesture") == "pointing" and
                    "id" in response_data):
                    
                    # Test voice result message
                    voice_message = {
                        "type": "voice_result",
                        "result": "Voice command processed successfully"
                    }
                    
                    await websocket.send(json.dumps(voice_message))
                    response2 = await asyncio.wait_for(websocket.recv(), timeout=10)
                    response2_data = json.loads(response2)
                    
                    if (response2_data.get("type") == "voice_processed" and
                        "result" in response2_data):
                        self.log_result("WebSocket", True, "WebSocket communication working correctly")
                        return True
                    else:
                        self.log_result("WebSocket", False, "Voice result message failed", response2_data)
                        return False
                else:
                    self.log_result("WebSocket", False, "Gesture message failed", response_data)
                    return False
                    
        except asyncio.TimeoutError:
            self.log_result("WebSocket", False, "WebSocket timeout", "Connection timed out")
            return False
        except Exception as e:
            self.log_result("WebSocket", False, "WebSocket connection failed", str(e))
            return False
    
    def test_error_handling(self):
        """Test error handling for invalid requests"""
        error_tests = [
            {
                "name": "Invalid Gesture Data",
                "endpoint": f"{API_BASE}/gesture",
                "method": "POST",
                "data": {"invalid_field": "test"}
            },
            {
                "name": "Invalid Voice Command",
                "endpoint": f"{API_BASE}/voice",
                "method": "POST",
                "data": {"command": ""}  # Empty command
            },
            {
                "name": "Invalid Virtual Action",
                "endpoint": f"{API_BASE}/virtual-action",
                "method": "POST",
                "data": {"action_type": ""}  # Empty action type
            }
        ]
        
        success_count = 0
        for test in error_tests:
            try:
                if test["method"] == "POST":
                    response = self.session.post(test["endpoint"], json=test["data"])
                else:
                    response = self.session.get(test["endpoint"])
                
                # We expect either 400 (Bad Request) or 422 (Validation Error) for invalid data
                if response.status_code in [400, 422]:
                    success_count += 1
                elif response.status_code == 200:
                    # If it returns 200, check if there's an error field in response
                    try:
                        data = response.json()
                        if "error" in data:
                            success_count += 1
                        else:
                            self.log_result(test["name"], False, "Should have returned error", data)
                    except:
                        self.log_result(test["name"], False, "Invalid response for bad data", response.text)
                else:
                    self.log_result(test["name"], False, f"Unexpected status code: {response.status_code}", response.text)
            except Exception as e:
                self.log_result(test["name"], False, "Request failed", str(e))
        
        if success_count == len(error_tests):
            self.log_result("Error Handling", True, "All error cases handled correctly")
            return True
        else:
            self.log_result("Error Handling", False, f"Only {success_count}/{len(error_tests)} error cases handled")
            return False
    
    async def run_all_tests(self):
        """Run all backend tests"""
        print("=" * 60)
        print("VIRTUAL COMPUTER CONTROL BACKEND API TESTS")
        print("=" * 60)
        print(f"Testing against: {API_BASE}")
        print(f"Session ID: {self.session_id}")
        print("=" * 60)
        
        # Run synchronous tests
        tests = [
            self.test_health_check,
            self.test_gesture_logging,
            self.test_voice_commands,
            self.test_virtual_actions,
            self.test_get_gestures,
            self.test_get_virtual_actions,
            self.test_error_handling
        ]
        
        results = []
        for test in tests:
            result = test()
            results.append(result)
        
        # Run WebSocket test
        ws_result = await self.test_websocket()
        results.append(ws_result)
        
        # Print summary
        print("\n" + "=" * 60)
        print("TEST SUMMARY")
        print("=" * 60)
        
        passed = sum(results)
        total = len(results)
        
        print(f"Total Tests: {total}")
        print(f"Passed: {passed}")
        print(f"Failed: {total - passed}")
        print(f"Success Rate: {(passed/total)*100:.1f}%")
        
        if passed == total:
            print("\n🎉 ALL TESTS PASSED! Backend API is working correctly.")
        else:
            print(f"\n⚠️  {total - passed} tests failed. Check the details above.")
        
        print("\nDetailed Results:")
        for result in self.test_results:
            status = "✅" if result['success'] else "❌"
            print(f"{status} {result['test']}: {result['message']}")
        
        return passed == total

async def main():
    """Main test runner"""
    tester = VirtualControlTester()
    success = await tester.run_all_tests()
    return success

if __name__ == "__main__":
    success = asyncio.run(main())
    exit(0 if success else 1)