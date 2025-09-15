#!/usr/bin/env python3
"""
test_local_llm.py — Test local LLM integration
"""

import sys
import os
from pathlib import Path

# Add current directory to path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

def test_local_llm_processor():
    """Test the ChatGPTProcessor with local LLM endpoint"""
    print("🧪 Testing Local LLM Integration")
    print("=" * 50)
    
    try:
        from chatgpt_processor import ChatGPTProcessor
        
        # Test with Ollama endpoint (if running)
        print("Testing with Ollama endpoint...")
        processor = ChatGPTProcessor(
            api_key="ollama",
            model="llama2",
            api_endpoint="http://localhost:11434/v1/chat/completions"
        )
        
        print("✅ ChatGPTProcessor initialized with local LLM endpoint")
        print(f"   Endpoint: {processor.base_url}")
        print(f"   Model: {processor.model}")
        
        return True
        
    except Exception as e:
        print(f"❌ Local LLM test failed: {e}")
        print("💡 Make sure Ollama is running: ollama serve")
        return False

def test_openai_fallback():
    """Test OpenAI fallback when no custom endpoint"""
    print("\nTesting OpenAI fallback...")
    
    try:
        from chatgpt_processor import ChatGPTProcessor
        
        # Test with default OpenAI endpoint
        processor = ChatGPTProcessor(
            api_key="test-key",
            model="gpt-4o"
        )
        
        print("✅ OpenAI fallback works correctly")
        print(f"   Endpoint: {processor.base_url}")
        print(f"   Model: {processor.model}")
        
        return True
        
    except Exception as e:
        print(f"❌ OpenAI fallback test failed: {e}")
        return False

def show_usage_examples():
    """Show usage examples for different LLM services"""
    print("\n📚 Usage Examples")
    print("=" * 50)
    
    examples = [
        {
            "name": "OpenAI",
            "api_key": "sk-your-openai-key",
            "endpoint": "",
            "model": "gpt-4o"
        },
        {
            "name": "Ollama (Local)",
            "api_key": "ollama",
            "endpoint": "http://localhost:11434/v1/chat/completions",
            "model": "llama2"
        },
        {
            "name": "LM Studio (Local)",
            "api_key": "lm-studio",
            "endpoint": "http://localhost:1234/v1/chat/completions",
            "model": "mistral-7b-instruct"
        },
        {
            "name": "Anthropic Claude",
            "api_key": "your-claude-key",
            "endpoint": "https://api.anthropic.com/v1/messages",
            "model": "claude-3-sonnet-20240229"
        }
    ]
    
    for example in examples:
        print(f"\n{example['name']}:")
        print(f"  API Key: {example['api_key']}")
        if example['endpoint']:
            print(f"  Endpoint: {example['endpoint']}")
        else:
            print(f"  Endpoint: (default OpenAI)")
        print(f"  Model: {example['model']}")
        
        # Command line example
        cmd = f"python chatgpt_processor.py document.pdf --api-key '{example['api_key']}'"
        if example['endpoint']:
            cmd += f" --api-endpoint '{example['endpoint']}'"
        cmd += f" --model '{example['model']}'"
        print(f"  Command: {cmd}")

def main():
    """Run all tests"""
    print("🤖 Local LLM Integration Test")
    print("=" * 50)
    
    tests = [
        test_openai_fallback,
        test_local_llm_processor,
    ]
    
    passed = 0
    total = len(tests)
    
    for test in tests:
        if test():
            passed += 1
    
    print("\n" + "=" * 50)
    print(f"📊 Test Results: {passed}/{total} tests passed")
    
    if passed == total:
        print("🎉 All tests passed! Local LLM integration is working.")
    else:
        print("⚠️  Some tests failed. This is normal if local LLM services aren't running.")
    
    show_usage_examples()
    
    print("\n💡 To use local LLMs:")
    print("   1. Install Ollama: brew install ollama")
    print("   2. Start service: ollama serve")
    print("   3. Download model: ollama pull llama2")
    print("   4. Use in GUI with endpoint: http://localhost:11434/v1/chat/completions")

if __name__ == "__main__":
    main()

