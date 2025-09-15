#!/usr/bin/env python3
"""
fix_ollama.py — Fix Ollama setup for OpenAI-compatible API
"""

import requests
import json
import subprocess
import sys
import time

def check_ollama_status():
    """Check if Ollama is running and what endpoints are available"""
    print("🔍 Checking Ollama Status")
    print("=" * 40)
    
    # Check if Ollama is running
    try:
        response = requests.get("http://localhost:11434/api/tags", timeout=5)
        if response.status_code == 200:
            print("✅ Ollama is running")
            models = response.json().get('models', [])
            print(f"📦 Available models: {len(models)}")
            for model in models:
                print(f"   - {model['name']}")
            return True
        else:
            print(f"❌ Ollama responded with status {response.status_code}")
            return False
    except requests.exceptions.ConnectionError:
        print("❌ Ollama is not running")
        return False
    except Exception as e:
        print(f"❌ Error checking Ollama: {e}")
        return False

def test_ollama_native_api():
    """Test the native Ollama API"""
    print("\n🧪 Testing Native Ollama API")
    print("-" * 35)
    
    try:
        payload = {
            "model": "llama3:latest",
            "prompt": "Say hello in one word",
            "stream": False
        }
        
        response = requests.post(
            "http://localhost:11434/api/generate",
            json=payload,
            timeout=30
        )
        
        if response.status_code == 200:
            result = response.json()
            print("✅ Native API works!")
            print(f"Response: {result.get('response', 'No response')}")
            return True
        else:
            print(f"❌ Native API failed: {response.status_code}")
            print(f"Error: {response.text}")
            return False
            
    except Exception as e:
        print(f"❌ Native API test failed: {e}")
        return False

def test_openai_compatible_api():
    """Test the OpenAI-compatible API"""
    print("\n🧪 Testing OpenAI-Compatible API")
    print("-" * 40)
    
    try:
        payload = {
            "model": "llama3:latest",
            "messages": [
                {"role": "user", "content": "Say hello in one word"}
            ],
            "stream": False
        }
        
        response = requests.post(
            "http://localhost:11434/v1/chat/completions",
            json=payload,
            timeout=30
        )
        
        if response.status_code == 200:
            result = response.json()
            print("✅ OpenAI-compatible API works!")
            content = result['choices'][0]['message']['content']
            print(f"Response: {content}")
            return True
        else:
            print(f"❌ OpenAI-compatible API failed: {response.status_code}")
            print(f"Error: {response.text}")
            return False
            
    except Exception as e:
        print(f"❌ OpenAI-compatible API test failed: {e}")
        return False

def restart_ollama_with_openai_api():
    """Restart Ollama with OpenAI-compatible API enabled"""
    print("\n🔄 Restarting Ollama with OpenAI API")
    print("-" * 45)
    
    try:
        # Kill existing Ollama processes
        print("Stopping existing Ollama processes...")
        subprocess.run(["pkill", "-f", "ollama"], capture_output=True)
        time.sleep(2)
        
        # Start Ollama with OpenAI-compatible API
        print("Starting Ollama with OpenAI-compatible API...")
        subprocess.Popen([
            "ollama", "serve", "--enable-openai"
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        
        # Wait for service to start
        print("Waiting for Ollama to start...")
        time.sleep(5)
        
        # Test if it's working
        if test_openai_compatible_api():
            print("✅ Ollama restarted successfully with OpenAI API!")
            return True
        else:
            print("❌ Ollama restart failed")
            return False
            
    except Exception as e:
        print(f"❌ Failed to restart Ollama: {e}")
        return False

def create_ollama_adapter():
    """Create an adapter for the native Ollama API"""
    print("\n🔧 Creating Ollama Adapter")
    print("-" * 30)
    
    adapter_code = '''
import requests
import json

class OllamaAdapter:
    def __init__(self, base_url="http://localhost:11434"):
        self.base_url = base_url
    
    def chat_completions(self, model, messages, **kwargs):
        """Convert OpenAI format to Ollama format"""
        
        # Convert messages to prompt
        prompt_parts = []
        for msg in messages:
            if msg['role'] == 'system':
                prompt_parts.append(f"System: {msg['content']}")
            elif msg['role'] == 'user':
                prompt_parts.append(f"User: {msg['content']}")
            elif msg['role'] == 'assistant':
                prompt_parts.append(f"Assistant: {msg['content']}")
        
        prompt = "\\n\\n".join(prompt_parts) + "\\n\\nAssistant:"
        
        # Call Ollama native API
        payload = {
            "model": model,
            "prompt": prompt,
            "stream": False
        }
        
        response = requests.post(
            f"{self.base_url}/api/generate",
            json=payload,
            timeout=60
        )
        
        if response.status_code == 200:
            result = response.json()
            
            # Convert back to OpenAI format
            return {
                "choices": [{
                    "message": {
                        "role": "assistant",
                        "content": result.get('response', '')
                    }
                }],
                "usage": {
                    "total_tokens": result.get('eval_count', 0)
                }
            }
        else:
            raise Exception(f"Ollama API error: {response.status_code} - {response.text}")
'''
    
    try:
        with open("ollama_adapter.py", "w") as f:
            f.write(adapter_code)
        print("✅ Ollama adapter created: ollama_adapter.py")
        return True
    except Exception as e:
        print(f"❌ Failed to create adapter: {e}")
        return False

def show_solutions():
    """Show different solutions for the Ollama API issue"""
    print("\n💡 Solutions")
    print("=" * 20)
    
    print("Option 1: Restart Ollama with OpenAI API")
    print("  ollama serve --enable-openai")
    print()
    
    print("Option 2: Use Ollama native API (requires code changes)")
    print("  - Use /api/generate instead of /v1/chat/completions")
    print("  - Different request format")
    print()
    
    print("Option 3: Use a different local LLM service")
    print("  - LM Studio: Download from lmstudio.ai")
    print("  - Text Generation WebUI")
    print()
    
    print("Option 4: Use OpenAI API instead")
    print("  - Leave endpoint empty in GUI")
    print("  - Use your OpenAI API key")

def main():
    """Main function"""
    print("🔧 Ollama OpenAI API Fix Tool")
    print("=" * 50)
    
    # Check current status
    ollama_running = check_ollama_status()
    
    if not ollama_running:
        print("❌ Ollama is not running. Please start it first:")
        print("   ollama serve")
        return
    
    # Test both APIs
    native_works = test_ollama_native_api()
    openai_works = test_openai_compatible_api()
    
    if openai_works:
        print("\n🎉 OpenAI-compatible API is working!")
        print("You can use the standard configuration in the GUI.")
    elif native_works:
        print("\n⚠️  Only native API works. Creating adapter...")
        if create_ollama_adapter():
            print("Use the adapter in your code.")
        show_solutions()
    else:
        print("\n❌ Neither API works. Ollama may need restart.")
        show_solutions()

if __name__ == "__main__":
    main()

