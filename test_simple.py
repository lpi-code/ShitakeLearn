#!/usr/bin/env python3
"""
test_simple.py — Simple test to verify the system works
"""

import sys
import os

# Add current directory to path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

def test_imports():
    """Test that all required modules can be imported"""
    print("🧪 Testing imports...")
    
    try:
        import genanki
        print("✅ genanki imported successfully")
    except ImportError as e:
        print(f"❌ genanki failed: {e}")
        return False
    
    try:
        import markdown
        print("✅ markdown imported successfully")
    except ImportError as e:
        print(f"❌ markdown failed: {e}")
        return False
    
    try:
        import requests
        print("✅ requests imported successfully")
    except ImportError as e:
        print(f"❌ requests failed: {e}")
        return False
    
    try:
        from ShitakeLearn.md2anki import parse_markdown, build_deck
        print("✅ md2anki imported successfully")
    except ImportError as e:
        print(f"❌ md2anki failed: {e}")
        return False
    
    return True

def test_basic_functionality():
    """Test basic functionality without API calls"""
    print("\n🧪 Testing basic functionality...")
    
    try:
        from ShitakeLearn.md2anki import parse_markdown
        
        # Test markdown parsing
        test_content = """
# Test Deck

Type: basic
Tags: test
Front:
What is 2+2?
---
Back:
4

===

Type: reversed
Tags: test
Front:
What is the capital of France?
---
Back:
Paris
"""
        
        deck_name, cards = parse_markdown(test_content)
        print(f"✅ Parsed {len(cards)} cards successfully")
        print(f"✅ Deck name: {deck_name}")
        
        return True
        
    except Exception as e:
        print(f"❌ Basic functionality test failed: {e}")
        return False

def test_gui_import():
    """Test GUI import"""
    print("\n🧪 Testing GUI import...")
    
    try:
        import tkinter as tk
        print("✅ tkinter available")
        
        # Try to import our GUI (without running it)
        import anki_generator_gui
        print("✅ anki_generator_gui imported successfully")
        
        return True
        
    except Exception as e:
        print(f"❌ GUI import failed: {e}")
        return False

def main():
    """Run all tests"""
    print("🤖 Anki Card Generator - System Test")
    print("=" * 50)
    
    tests = [
        test_imports,
        test_basic_functionality,
        test_gui_import,
    ]
    
    passed = 0
    total = len(tests)
    
    for test in tests:
        if test():
            passed += 1
        print()
    
    print("=" * 50)
    print(f"📊 Test Results: {passed}/{total} tests passed")
    
    if passed == total:
        print("🎉 All tests passed! The system is ready to use.")
        print("\n🚀 To start the GUI:")
        print("   source venv/bin/activate")
        print("   python anki_generator_gui.py")
    else:
        print("⚠️  Some tests failed. Check the errors above.")
        print("\n💡 To fix dependency issues:")
        print("   source venv/bin/activate")
        print("   pip install -r requirements.txt")

if __name__ == "__main__":
    main()

