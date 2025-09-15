#!/usr/bin/env python3
"""
test_dynamic_models.py — Test dynamic model loading functionality
"""

import requests
import json

def test_ollama_models():
    """Test fetching models from Ollama"""
    print("🧪 Testing Ollama Model Loading")
    print("-" * 35)
    
    try:
        response = requests.get("http://localhost:11434/api/tags", timeout=10)
        if response.status_code == 200:
            data = response.json()
            models = [model['name'] for model in data.get('models', [])]
            print(f"✅ Found {len(models)} models:")
            for model in models:
                print(f"   - {model}")
            return models
        else:
            print(f"❌ Failed to get models: {response.status_code}")
            return []
    except Exception as e:
        print(f"❌ Error: {e}")
        return []

def test_lm_studio_models():
    """Test fetching models from LM Studio"""
    print("\n🧪 Testing LM Studio Model Loading")
    print("-" * 40)
    
    try:
        response = requests.get("http://localhost:1234/v1/models", timeout=10)
        if response.status_code == 200:
            data = response.json()
            models = [model['id'] for model in data.get('data', [])]
            print(f"✅ Found {len(models)} models:")
            for model in models:
                print(f"   - {model}")
            return models
        else:
            print(f"❌ LM Studio not running or no models: {response.status_code}")
            return []
    except Exception as e:
        print(f"❌ LM Studio not available: {e}")
        return []

def test_openai_compatible_models():
    """Test fetching models from a generic OpenAI-compatible endpoint"""
    print("\n🧪 Testing OpenAI-Compatible Model Loading")
    print("-" * 50)
    
    endpoints_to_test = [
        ("Ollama OpenAI API", "http://localhost:11434/v1/models"),
        ("LM Studio OpenAI API", "http://localhost:1234/v1/models"),
    ]
    
    for name, endpoint in endpoints_to_test:
        print(f"\nTesting {name}...")
        try:
            response = requests.get(endpoint, timeout=10)
            if response.status_code == 200:
                data = response.json()
                models = [model['id'] for model in data.get('data', [])]
                print(f"✅ Found {len(models)} models:")
                for model in models:
                    print(f"   - {model}")
            else:
                print(f"❌ Failed: {response.status_code}")
        except Exception as e:
            print(f"❌ Error: {e}")

def simulate_gui_behavior():
    """Simulate the GUI model loading behavior"""
    print("\n🎮 Simulating GUI Model Loading")
    print("-" * 40)
    
    # Test different endpoint scenarios
    scenarios = [
        {
            "name": "OpenAI (empty endpoint)",
            "endpoint": "",
            "expected": ["gpt-4o", "gpt-4", "gpt-3.5-turbo", "gpt-4-turbo"]
        },
        {
            "name": "Ollama",
            "endpoint": "http://localhost:11434/v1/chat/completions",
            "expected": "dynamic"
        },
        {
            "name": "LM Studio",
            "endpoint": "http://localhost:1234/v1/chat/completions",
            "expected": "dynamic"
        }
    ]
    
    for scenario in scenarios:
        print(f"\n📋 {scenario['name']}:")
        
        if scenario['endpoint'] == "":
            # OpenAI case
            models = ["gpt-4o", "gpt-4", "gpt-3.5-turbo", "gpt-4-turbo"]
            print(f"   Models: {models}")
        else:
            # Local LLM case
            if "11434" in scenario['endpoint']:
                models = test_ollama_models()
            elif "1234" in scenario['endpoint']:
                models = test_lm_studio_models()
            else:
                models = []
            
            if models:
                print(f"   Models loaded: {len(models)}")
            else:
                print("   No models available")

def main():
    """Main test function"""
    print("🤖 Dynamic Model Loading Test")
    print("=" * 50)
    
    # Test individual APIs
    ollama_models = test_ollama_models()
    lm_studio_models = test_lm_studio_models()
    
    # Test OpenAI-compatible endpoints
    test_openai_compatible_models()
    
    # Simulate GUI behavior
    simulate_gui_behavior()
    
    # Summary
    print("\n📊 Summary")
    print("=" * 20)
    
    total_models = len(ollama_models) + len(lm_studio_models)
    print(f"Total models found: {total_models}")
    
    if ollama_models:
        print(f"✅ Ollama: {len(ollama_models)} models available")
    else:
        print("❌ Ollama: No models or not running")
    
    if lm_studio_models:
        print(f"✅ LM Studio: {len(lm_studio_models)} models available")
    else:
        print("❌ LM Studio: Not running or no models")
    
    print("\n💡 GUI Features:")
    print("- Dynamic model loading from API endpoints")
    print("- Auto-refresh when endpoint changes")
    print("- Manual refresh button (🔄)")
    print("- Fallback to default OpenAI models")

if __name__ == "__main__":
    main()

