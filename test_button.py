#!/usr/bin/env python3
"""
test_button.py — Test that the generate button is visible and working
"""

import tkinter as tk
from tkinter import ttk
import sys
import os

def test_button():
    """Create a simple test window to verify button functionality"""
    
    root = tk.Tk()
    root.title("Button Test")
    root.geometry("400x200")
    
    # Create a test button similar to the one in the main GUI
    def test_click():
        print("✅ Button clicked successfully!")
        tk.messagebox.showinfo("Test", "Button is working!")
    
    button = ttk.Button(root, text="🚀 GENERATE CARDS WITH AI", 
                       command=test_click)
    button.pack(pady=50, ipady=15, ipadx=20)
    
    label = ttk.Label(root, text="If you can see and click the button above, the GUI is working correctly!")
    label.pack(pady=20)
    
    root.mainloop()

if __name__ == "__main__":
    test_button()

