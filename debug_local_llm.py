#!/usr/bin/env python3
"""
debug_local_llm.py — Debug local LLM connection issues
"""

import requests
import json
import sys

def test_endpoint(endpoint, api_key, model):
    """Test a specific endpoint with detailed debugging"""
    print(f"🧪 Testing endpoint: {endpoint}")
    print(f"   Model: {model}")
    print(f"   API Key: {api_key[:10]}..." if len(api_key) > 10 else api_key)
    print("-" * 50)
    
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json"
    }
    
    # Simple test payload
    payload = {
        "model": model,
        "messages": [
            {"role": "user", "content": "Hello, respond with just 'OK'"}
        ],
        "max_tokens": 10,
        "temperature": 0.1
    }
    
    try:
        print("📤 Sending request...")
        print(f"Payload: {json.dumps(payload, indent=2)}")
        
        response = requests.post(endpoint, headers=headers, json=payload, timeout=30)
        
        print(f"📥 Response status: {response.status_code}")
        print(f"Response headers: {dict(response.headers)}")
        
        if response.status_code == 200:
            print("✅ Success!")
            try:
                result = response.json()
                print(f"Response: {json.dumps(result, indent=2)}")
                return True
            except:
                print(f"Raw response: {response.text}")
                return True
        else:
            print(f"❌ Error {response.status_code}")
            print(f"Error response: {response.text}")
            
            # Try to parse error details
            try:
                error_data = response.json()
                print(f"Error details: {json.dumps(error_data, indent=2)}")
            except:
                pass
            
            return False
            
    except requests.exceptions.ConnectionError as e:
        print(f"❌ Connection error: {e}")
        print("💡 Make sure the local LLM service is running")
        return False
    except requests.exceptions.Timeout as e:
        print(f"❌ Timeout error: {e}")
        print("💡 The service might be overloaded or not responding")
        return False
    except Exception as e:
        print(f"❌ Unexpected error: {e}")
        return False

def test_common_endpoints():
    """Test common local LLM endpoints"""
    print("🔍 Testing Common Local LLM Endpoints")
    print("=" * 60)
    
    endpoints = [
        {
            "name": "Ollama",
            "endpoint": "http://localhost:11434/v1/chat/completions",
            "api_key": "ollama",
            "model": "llama2"
        },
        {
            "name": "LM Studio",
            "endpoint": "http://localhost:1234/v1/chat/completions",
            "api_key": "lm-studio",
            "model": "gpt-3.5-turbo"
        },
        {
            "name": "Text Generation WebUI",
            "endpoint": "http://localhost:5000/v1/chat/completions",
            "api_key": "text-generation-webui",
            "model": "gpt-3.5-turbo"
        },
        {
            "name": "LocalAI",
            "endpoint": "http://localhost:8080/v1/chat/completions",
            "api_key": "localai",
            "model": "gpt-3.5-turbo"
        }
    ]
    
    working_endpoints = []
    
    for endpoint_config in endpoints:
        print(f"\n🔧 Testing {endpoint_config['name']}...")
        if test_endpoint(
            endpoint_config['endpoint'],
            endpoint_config['api_key'],
            endpoint_config['model']
        ):
            working_endpoints.append(endpoint_config)
        print()
    
    return working_endpoints

def check_service_status():
    """Check if common services are running"""
    print("🔍 Checking Service Status")
    print("=" * 40)
    
    services = [
        ("Ollama", "http://localhost:11434"),
        ("LM Studio", "http://localhost:1234"),
        ("Text Generation WebUI", "http://localhost:5000"),
        ("LocalAI", "http://localhost:8080")
    ]
    
    for name, base_url in services:
        try:
            response = requests.get(base_url, timeout=5)
            print(f"✅ {name}: Running (status {response.status_code})")
        except requests.exceptions.ConnectionError:
            print(f"❌ {name}: Not running")
        except Exception as e:
            print(f"⚠️  {name}: Error - {e}")

def get_ollama_models():
    """Check what models are available in Ollama"""
    print("\n🤖 Checking Ollama Models")
    print("-" * 30)
    
    try:
        response = requests.get("http://localhost:11434/api/tags", timeout=10)
        if response.status_code == 200:
            data = response.json()
            models = data.get('models', [])
            if models:
                print("Available models:")
                for model in models:
                    print(f"  - {model['name']}")
                return [model['name'] for model in models]
            else:
                print("No models found. Try: ollama pull llama2")
                return []
        else:
            print(f"Error getting models: {response.status_code}")
            return []
    except requests.exceptions.ConnectionError:
        print("Ollama not running")
        return []
    except Exception as e:
        print(f"Error: {e}")
        return []

def suggest_fixes():
    """Suggest common fixes for local LLM issues"""
    print("\n💡 Common Fixes")
    print("=" * 20)
    
    print("1. For Ollama:")
    print("   brew install ollama")
    print("   ollama serve")
    print("   ollama pull llama2")
    print()
    
    print("2. For LM Studio:")
    print("   - Download from lmstudio.ai")
    print("   - Install and launch")
    print("   - Download a model")
    print("   - Start local server")
    print()
    
    print("3. For Text Generation WebUI:")
    print("   git clone https://github.com/oobabooga/text-generation-webui.git")
    print("   cd text-generation-webui")
    print("   pip install -r requirements.txt")
    print("   python server.py --api --listen")
    print()
    
    print("4. Common Issues:")
    print("   - Wrong port number")
    print("   - Service not running")
    print("   - Model not downloaded")
    print("   - API key format")
    print("   - Endpoint URL format")

def main():
    """Main debugging function"""
    print("🐛 Local LLM Debug Tool")
    print("=" * 50)
    
    # Check service status first
    check_service_status()
    
    # Test common endpoints
    working_endpoints = test_common_endpoints()
    
    # Check Ollama models if available
    ollama_models = get_ollama_models()
    
    # Summary
    print("\n📊 Summary")
    print("=" * 20)
    
    if working_endpoints:
        print(f"✅ Found {len(working_endpoints)} working endpoint(s):")
        for endpoint in working_endpoints:
            print(f"   - {endpoint['name']}: {endpoint['endpoint']}")
            print(f"     Model: {endpoint['model']}")
    else:
        print("❌ No working endpoints found")
        print("💡 Try starting a local LLM service first")
    
    if ollama_models:
        print(f"\n🤖 Ollama has {len(ollama_models)} model(s) available")
    
    suggest_fixes()

if __name__ == "__main__":
    main()

