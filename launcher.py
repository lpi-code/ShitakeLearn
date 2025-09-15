#!/usr/bin/env python3
"""
launcher.py — Simple launcher for the Anki Card Generator system
"""

import sys
import os
import subprocess
from pathlib import Path

def main():
    """Launch the appropriate interface based on arguments"""
    
    if len(sys.argv) > 1:
        # Command line mode
        if sys.argv[1] == "gui":
            # Launch GUI
            try:
                subprocess.run([sys.executable, "anki_generator_gui.py"] + sys.argv[2:])
            except FileNotFoundError:
                print("❌ GUI file not found. Make sure anki_generator_gui.py is in the current directory.")
                sys.exit(1)
                
        elif sys.argv[1] == "cli":
            # Launch command line processor
            try:
                subprocess.run([sys.executable, "chatgpt_processor.py"] + sys.argv[2:])
            except FileNotFoundError:
                print("❌ CLI processor not found. Make sure chatgpt_processor.py is in the current directory.")
                sys.exit(1)
                
        elif sys.argv[1] == "convert":
            # Convert markdown to Anki
            if len(sys.argv) < 3:
                print("Usage: python launcher.py convert <markdown_file> [output_file]")
                sys.exit(1)
                
            md_file = sys.argv[2]
            output_file = sys.argv[3] if len(sys.argv) > 3 else None
            
            try:
                cmd = [sys.executable, "ShitakeLearn/md2anki.py", md_file]
                if output_file:
                    cmd.extend(["-o", output_file])
                subprocess.run(cmd)
            except FileNotFoundError:
                print("❌ md2anki.py not found. Make sure ShitakeLearn/md2anki.py exists.")
                sys.exit(1)
                
        else:
            print_usage()
    else:
        # No arguments - launch GUI by default
        try:
            # Try full GUI first
            subprocess.run([sys.executable, "anki_generator_gui.py"])
        except FileNotFoundError:
            print("❌ GUI file not found. Make sure anki_generator_gui.py is in the current directory.")
            sys.exit(1)
        except Exception as e:
            print(f"❌ Full GUI failed: {e}")
            print("🔄 Trying simple GUI instead...")
            try:
                subprocess.run([sys.executable, "simple_gui.py"])
            except FileNotFoundError:
                print("❌ Simple GUI also not found.")
                print("💡 Try installing dependencies first:")
                print("   pip install -r requirements.txt")
                sys.exit(1)

def print_usage():
    """Print usage information"""
    print("""
🤖 Anki Card Generator Launcher

Usage:
  python launcher.py                    # Launch GUI (default)
  python launcher.py gui                # Launch GUI explicitly
  python launcher.py cli <args>         # Launch command line processor
  python launcher.py convert <file>     # Convert markdown to Anki deck

Examples:
  python launcher.py
  python launcher.py cli document.pdf --api-key sk-... --language French
  python launcher.py convert cards.md -o deck.apkg

For more information, see SETUP.md
""")

if __name__ == "__main__":
    main()
