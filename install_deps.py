#!/usr/bin/env python3
"""
install_deps.py — Install dependencies for Anki Card Generator
This script handles the installation of all required dependencies with proper error handling.
"""

import subprocess
import sys
import os

def run_command(command, description):
    """Run a command and handle errors"""
    print(f"Installing {description}...")
    try:
        result = subprocess.run(command, shell=True, check=True, capture_output=True, text=True)
        print(f"✅ {description} installed successfully")
        return True
    except subprocess.CalledProcessError as e:
        print(f"❌ Failed to install {description}")
        print(f"Error: {e.stderr}")
        return False

def main():
    """Install all dependencies"""
    print("🤖 Anki Card Generator - Dependency Installer")
    print("=" * 50)
    
    # Core dependencies
    core_deps = [
        ("pip install genanki markdown requests PyYAML", "Core dependencies"),
    ]
    
    # Optional dependencies (with fallback)
    optional_deps = [
        ("pip install PyMuPDF", "PyMuPDF (for PDF processing)"),
        ("pip install Pillow", "Pillow (for image processing)"),
        ("pip install python-pptx", "python-pptx (for PowerPoint processing)"),
        ("pip install pytesseract", "pytesseract (for OCR)"),
    ]
    
    # Install core dependencies first
    print("\n📦 Installing core dependencies...")
    for command, description in core_deps:
        if not run_command(command, description):
            print(f"❌ Critical dependency failed. Please install manually: {command}")
            return False
    
    # Install optional dependencies
    print("\n📦 Installing optional dependencies...")
    failed_optional = []
    for command, description in optional_deps:
        if not run_command(command, description):
            failed_optional.append(description)
    
    # Summary
    print("\n" + "=" * 50)
    print("📋 Installation Summary:")
    print("✅ Core dependencies installed")
    
    if failed_optional:
        print(f"⚠️  {len(failed_optional)} optional dependencies failed:")
        for dep in failed_optional:
            print(f"   - {dep}")
        print("\n💡 The application will work with limited functionality.")
        print("   You can install missing dependencies later with:")
        for dep in failed_optional:
            if "PyMuPDF" in dep:
                print("   pip install PyMuPDF")
            elif "Pillow" in dep:
                print("   pip install Pillow")
            elif "python-pptx" in dep:
                print("   pip install python-pptx")
            elif "pytesseract" in dep:
                print("   pip install pytesseract")
    else:
        print("✅ All dependencies installed successfully!")
    
    print("\n🚀 You can now run the application with:")
    print("   python launcher.py")
    
    # Check for Tesseract
    print("\n🔍 Checking for Tesseract OCR...")
    try:
        result = subprocess.run(["tesseract", "--version"], capture_output=True, text=True)
        print("✅ Tesseract OCR is installed")
    except FileNotFoundError:
        print("⚠️  Tesseract OCR not found")
        print("   Install instructions:")
        print("   macOS: brew install tesseract")
        print("   Ubuntu: sudo apt-get install tesseract-ocr")
        print("   Windows: Download from https://github.com/UB-Mannheim/tesseract/wiki")

if __name__ == "__main__":
    main()

