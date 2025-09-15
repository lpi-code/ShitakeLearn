#!/usr/bin/env python3
"""
simple_gui.py — Simplified GUI for Anki Card Generator (minimal dependencies)
This version works with just the basic dependencies and provides a text-based interface.
"""

import tkinter as tk
from tkinter import ttk, filedialog, messagebox, scrolledtext
import threading
import os
import sys
from pathlib import Path
import json
import subprocess
from typing import Dict, List, Optional


class SimpleAnkiGeneratorGUI:
    def __init__(self, root):
        self.root = root
        self.root.title("Anki Card Generator (Simple Mode)")
        self.root.geometry("1000x700")
        self.root.configure(bg='#f0f0f0')
        
        # State variables
        self.api_key = tk.StringVar()
        self.api_endpoint = tk.StringVar()
        self.selected_file = tk.StringVar()
        self.language = tk.StringVar(value="French")
        self.difficulty = tk.StringVar(value="beginner")
        self.subject = tk.StringVar()
        self.model = tk.StringVar(value="gpt-4o")
        
        self.generated_content = ""
        
        # Setup UI
        self.setup_ui()
        
        # Load saved settings
        self.load_settings()

    def setup_ui(self):
        """Setup the user interface"""
        
        # Main container
        main_frame = ttk.Frame(self.root, padding="10")
        main_frame.grid(row=0, column=0, sticky=(tk.W, tk.E, tk.N, tk.S))
        
        # Configure grid weights
        self.root.columnconfigure(0, weight=1)
        self.root.rowconfigure(0, weight=1)
        main_frame.columnconfigure(1, weight=1)
        main_frame.rowconfigure(4, weight=1)
        
        # Title
        title_label = ttk.Label(main_frame, text="🤖 Anki Card Generator (Simple Mode)", 
                               font=('Arial', 16, 'bold'))
        title_label.grid(row=0, column=0, columnspan=3, pady=(0, 20))
        
        # API Key section
        ttk.Label(main_frame, text="API Key:").grid(row=1, column=0, sticky=tk.W, pady=5)
        api_key_entry = ttk.Entry(main_frame, textvariable=self.api_key, show="*", width=50)
        api_key_entry.grid(row=1, column=1, sticky=(tk.W, tk.E), pady=5, padx=(10, 0))
        
        # API Endpoint section
        ttk.Label(main_frame, text="API Endpoint:").grid(row=2, column=0, sticky=tk.W, pady=5)
        endpoint_entry = ttk.Entry(main_frame, textvariable=self.api_endpoint, width=50)
        endpoint_entry.grid(row=2, column=1, sticky=(tk.W, tk.E), pady=5, padx=(10, 0))
        ttk.Label(main_frame, text="(Optional - leave empty for OpenAI)", font=('Arial', 8)).grid(row=2, column=2, sticky=tk.W, padx=(5, 0))
        
        # File selection section
        ttk.Label(main_frame, text="Select File:").grid(row=3, column=0, sticky=tk.W, pady=5)
        file_frame = ttk.Frame(main_frame)
        file_frame.grid(row=3, column=1, sticky=(tk.W, tk.E), pady=5, padx=(10, 0))
        file_frame.columnconfigure(0, weight=1)
        
        file_entry = ttk.Entry(file_frame, textvariable=self.selected_file, width=40)
        file_entry.grid(row=0, column=0, sticky=(tk.W, tk.E), padx=(0, 10))
        
        browse_button = ttk.Button(file_frame, text="Browse", command=self.browse_file)
        browse_button.grid(row=0, column=1)
        
        # Options section
        options_frame = ttk.LabelFrame(main_frame, text="Generation Options", padding="10")
        options_frame.grid(row=3, column=0, columnspan=3, sticky=(tk.W, tk.E), pady=10)
        options_frame.columnconfigure(1, weight=1)
        options_frame.columnconfigure(3, weight=1)
        
        # Language
        ttk.Label(options_frame, text="Language:").grid(row=0, column=0, sticky=tk.W, pady=5)
        language_combo = ttk.Combobox(options_frame, textvariable=self.language, 
                                     values=["French", "English", "Spanish", "German", "Italian", "Portuguese", "Chinese", "Japanese"])
        language_combo.grid(row=0, column=1, sticky=(tk.W, tk.E), pady=5, padx=(10, 20))
        
        # Difficulty
        ttk.Label(options_frame, text="Difficulty:").grid(row=0, column=2, sticky=tk.W, pady=5)
        difficulty_combo = ttk.Combobox(options_frame, textvariable=self.difficulty,
                                       values=["beginner", "intermediate", "advanced"])
        difficulty_combo.grid(row=0, column=3, sticky=(tk.W, tk.E), pady=5, padx=(10, 0))
        
        # Subject
        ttk.Label(options_frame, text="Subject:").grid(row=1, column=0, sticky=tk.W, pady=5)
        subject_entry = ttk.Entry(options_frame, textvariable=self.subject, width=20)
        subject_entry.grid(row=1, column=1, sticky=(tk.W, tk.E), pady=5, padx=(10, 20))
        
        # Model
        ttk.Label(options_frame, text="Model:").grid(row=1, column=2, sticky=tk.W, pady=5)
        self.model_combo = ttk.Combobox(options_frame, textvariable=self.model,
                                       values=["gpt-4o", "gpt-4", "gpt-3.5-turbo"])
        self.model_combo.grid(row=1, column=3, sticky=(tk.W, tk.E), pady=5, padx=(10, 0))
        
        # Refresh models button
        refresh_models_btn = ttk.Button(options_frame, text="🔄", width=3,
                                       command=self.refresh_models)
        refresh_models_btn.grid(row=1, column=4, padx=(5, 0), pady=5)
        
        # Generate button
        generate_button = ttk.Button(main_frame, text="🚀 Generate Cards", 
                                    command=self.generate_cards)
        generate_button.grid(row=4, column=0, columnspan=3, pady=20)
        
        # Progress bar
        self.progress = ttk.Progressbar(main_frame, mode='indeterminate')
        self.progress.grid(row=5, column=0, columnspan=3, sticky=(tk.W, tk.E), pady=5)
        
        # Status label
        self.status_label = ttk.Label(main_frame, text="Ready to generate cards")
        self.status_label.grid(row=6, column=0, columnspan=3, pady=5)
        
        # Text area for content
        text_frame = ttk.LabelFrame(main_frame, text="Generated Cards", padding="10")
        text_frame.grid(row=7, column=0, columnspan=3, sticky=(tk.W, tk.E, tk.N, tk.S), pady=10)
        text_frame.columnconfigure(0, weight=1)
        text_frame.rowconfigure(0, weight=1)
        main_frame.rowconfigure(7, weight=1)
        
        # Text area
        self.text_area = scrolledtext.ScrolledText(text_frame, wrap=tk.WORD, 
                                                  font=('Consolas', 10))
        self.text_area.grid(row=0, column=0, sticky=(tk.W, tk.E, tk.N, tk.S))
        
        # Actions frame
        actions_frame = ttk.Frame(main_frame)
        actions_frame.grid(row=8, column=0, columnspan=3, pady=10)
        
        # Save and generate buttons
        save_button = ttk.Button(actions_frame, text="💾 Save Markdown", 
                                command=self.save_markdown)
        save_button.pack(side=tk.LEFT, padx=5)
        
        generate_anki_button = ttk.Button(actions_frame, text="🎴 Generate Anki Deck", 
                                         command=self.generate_anki_deck)
        generate_anki_button.pack(side=tk.LEFT, padx=5)
        
        # Help button
        help_button = ttk.Button(actions_frame, text="❓ Help", 
                                command=self.show_help)
        help_button.pack(side=tk.LEFT, padx=5)

    def browse_file(self):
        """Open file dialog to select input file"""
        try:
            filename = filedialog.askopenfilename(
                title="Select file to process",
                filetypes=[
                    ("All files", "*.*"),
                    ("Text files", "*.txt"),
                    ("Markdown files", "*.md"),
                ]
            )
            
            if filename:
                self.selected_file.set(filename)
        except Exception as e:
            messagebox.showerror("Error", f"Failed to open file dialog: {e}")

    def generate_cards(self):
        """Generate Anki cards using a simple approach"""
        # Validate inputs
        if not self.api_key.get().strip():
            messagebox.showerror("Error", "Please enter your OpenAI API key")
            return
            
        if not self.selected_file.get().strip():
            messagebox.showerror("Error", "Please select a file to process")
            return
            
        if not os.path.exists(self.selected_file.get()):
            messagebox.showerror("Error", "Selected file does not exist")
            return
        
        # Start generation in separate thread
        self.progress.start()
        self.status_label.config(text="Generating cards...")
        
        thread = threading.Thread(target=self._generate_cards_thread)
        thread.daemon = True
        thread.start()

    def _generate_cards_thread(self):
        """Generate cards in background thread using command line approach"""
        try:
            # Read file content
            with open(self.selected_file.get(), 'r', encoding='utf-8') as f:
                content = f.read()
            
            # Create a temporary markdown file with the content
            temp_file = "temp_content.md"
            with open(temp_file, 'w', encoding='utf-8') as f:
                f.write(content)
            
            # Try to use the command line processor
            cmd = [
                sys.executable, "chatgpt_processor.py", 
                temp_file,
                "--api-key", self.api_key.get(),
                "--language", self.language.get(),
                "--difficulty", self.difficulty.get(),
                "--output", "temp_generated.md"
            ]
            
            if self.subject.get():
                cmd.extend(["--subject", self.subject.get()])
            
            if self.api_endpoint.get():
                cmd.extend(["--api-endpoint", self.api_endpoint.get()])
            
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
            
            # Clean up temp file
            if os.path.exists(temp_file):
                os.remove(temp_file)
            
            if result.returncode == 0:
                # Read generated content
                if os.path.exists("temp_generated.md"):
                    with open("temp_generated.md", 'r', encoding='utf-8') as f:
                        generated_content = f.read()
                    os.remove("temp_generated.md")
                    
                    self.root.after(0, self._generation_complete, generated_content)
                else:
                    self.root.after(0, self._generation_error, "Generated file not found")
            else:
                self.root.after(0, self._generation_error, result.stderr)
                
        except subprocess.TimeoutExpired:
            self.root.after(0, self._generation_error, "Generation timed out")
        except Exception as e:
            self.root.after(0, self._generation_error, str(e))

    def _generation_complete(self, content):
        """Handle successful generation"""
        self.progress.stop()
        self.generated_content = content
        self.text_area.delete(1.0, tk.END)
        self.text_area.insert(1.0, content)
        self.status_label.config(text="✅ Cards generated successfully!")

    def _generation_error(self, error_message):
        """Handle generation error"""
        self.progress.stop()
        self.status_label.config(text="❌ Generation failed")
        messagebox.showerror("Error", f"Failed to generate cards: {error_message}")

    def save_markdown(self):
        """Save current content as markdown file"""
        content = self.text_area.get(1.0, tk.END).strip()
        if not content:
            messagebox.showwarning("Warning", "No content to save")
            return
            
        filename = filedialog.asksaveasfilename(
            title="Save markdown file",
            defaultextension=".md",
            filetypes=[("Markdown files", "*.md"), ("All files", "*.*")]
        )
        
        if filename:
            try:
                with open(filename, 'w', encoding='utf-8') as f:
                    f.write(content)
                messagebox.showinfo("Success", f"Markdown saved to {filename}")
            except Exception as e:
                messagebox.showerror("Error", f"Failed to save file: {e}")

    def generate_anki_deck(self):
        """Generate Anki deck from current content"""
        content = self.text_area.get(1.0, tk.END).strip()
        if not content:
            messagebox.showwarning("Warning", "No content to generate deck from")
            return
            
        try:
            # Ask for output filename
            filename = filedialog.asksaveasfilename(
                title="Save Anki deck",
                defaultextension=".apkg",
                filetypes=[("Anki packages", "*.apkg"), ("All files", "*.*")]
            )
            
            if filename:
                # Save content to temp file
                temp_md = "temp_for_anki.md"
                with open(temp_md, 'w', encoding='utf-8') as f:
                    f.write(content)
                
                # Use md2anki to convert
                cmd = [sys.executable, "ShitakeLearn/md2anki.py", temp_md, "-o", filename]
                result = subprocess.run(cmd, capture_output=True, text=True)
                
                # Clean up
                if os.path.exists(temp_md):
                    os.remove(temp_md)
                
                if result.returncode == 0:
                    messagebox.showinfo("Success", f"Anki deck saved to {filename}")
                else:
                    messagebox.showerror("Error", f"Failed to generate Anki deck: {result.stderr}")
                    
        except Exception as e:
            messagebox.showerror("Error", f"Failed to generate Anki deck: {e}")

    def refresh_models(self):
        """Refresh the model list by querying the API endpoint"""
        endpoint = self.api_endpoint.get().strip()
        if not endpoint:
            # For OpenAI, use default models
            default_models = ["gpt-4o", "gpt-4", "gpt-3.5-turbo", "gpt-4-turbo"]
            self.model_combo['values'] = default_models
            messagebox.showinfo("Models Refreshed", "Loaded OpenAI models")
            return
        
        # For local LLMs, query the endpoint
        try:
            import requests
            
            # Try Ollama API first
            if "ollama" in endpoint.lower() or "11434" in endpoint:
                response = requests.get("http://localhost:11434/api/tags", timeout=10)
                if response.status_code == 200:
                    data = response.json()
                    models = [model['name'] for model in data.get('models', [])]
                    if models:
                        self.model_combo['values'] = models
                        # Set to first model if current model not available
                        if self.model.get() not in models:
                            self.model.set(models[0])
                        messagebox.showinfo("Models Refreshed", f"Loaded {len(models)} Ollama models")
                        return
            
            # Try LM Studio API
            if "lm-studio" in endpoint.lower() or "1234" in endpoint:
                response = requests.get("http://localhost:1234/v1/models", timeout=10)
                if response.status_code == 200:
                    data = response.json()
                    models = [model['id'] for model in data.get('data', [])]
                    if models:
                        self.model_combo['values'] = models
                        if self.model.get() not in models:
                            self.model.set(models[0])
                        messagebox.showinfo("Models Refreshed", f"Loaded {len(models)} LM Studio models")
                        return
            
            # If no specific API worked, show error
            messagebox.showerror("Error", "Could not fetch models from the endpoint. Make sure the service is running.")
            
        except requests.exceptions.ConnectionError:
            messagebox.showerror("Error", "Could not connect to the API endpoint. Make sure the service is running.")
        except Exception as e:
            messagebox.showerror("Error", f"Failed to refresh models: {e}")

    def show_help(self):
        """Show help dialog"""
        help_text = """
🤖 Anki Card Generator - Simple Mode

This is a simplified version that works with minimal dependencies.

Requirements:
1. API key (OpenAI or compatible service)
2. Basic Python dependencies (requests, genanki, markdown)

Supported file types:
- Text files (.txt)
- Markdown files (.md)

Supported APIs:
- OpenAI (default)
- Local LLMs (Ollama, LM Studio, etc.)
- Any OpenAI-compatible API

Usage:
1. Enter your API key
2. (Optional) Enter custom API endpoint for local LLMs
3. Select a text or markdown file
4. Configure language and difficulty
5. Click "Generate Cards"
6. Review and edit the generated cards
7. Save as markdown or generate Anki deck

Examples:
- OpenAI: Leave endpoint empty
- Ollama: http://localhost:11434/v1/chat/completions
- LM Studio: http://localhost:1234/v1/chat/completions

For advanced features (PDF, images, PowerPoint), install all dependencies:
pip install -r requirements.txt

Then use the full version:
python anki_generator_gui.py

See LOCAL_LLM_SETUP.md for detailed local LLM setup instructions.
"""
        messagebox.showinfo("Help", help_text)

    def load_settings(self):
        """Load saved settings from file"""
        settings_file = Path.home() / ".anki_generator_settings.json"
        if settings_file.exists():
            try:
                with open(settings_file, 'r') as f:
                    settings = json.load(f)
                    self.api_key.set(settings.get('api_key', ''))
                    self.api_endpoint.set(settings.get('api_endpoint', ''))
                    self.language.set(settings.get('language', 'French'))
                    self.difficulty.set(settings.get('difficulty', 'beginner'))
                    self.subject.set(settings.get('subject', ''))
                    self.model.set(settings.get('model', 'gpt-4o'))
            except Exception as e:
                print(f"Failed to load settings: {e}")

    def save_settings(self):
        """Save current settings to file"""
        settings_file = Path.home() / ".anki_generator_settings.json"
        try:
            settings = {
                'api_key': self.api_key.get(),
                'api_endpoint': self.api_endpoint.get(),
                'language': self.language.get(),
                'difficulty': self.difficulty.get(),
                'subject': self.subject.get(),
                'model': self.model.get()
            }
            with open(settings_file, 'w') as f:
                json.dump(settings, f)
        except Exception as e:
            print(f"Failed to save settings: {e}")

    def on_closing(self):
        """Handle window closing"""
        self.save_settings()
        self.root.destroy()


def main():
    root = tk.Tk()
    app = SimpleAnkiGeneratorGUI(root)
    
    # Handle window closing
    root.protocol("WM_DELETE_WINDOW", app.on_closing)
    
    # Start the GUI
    root.mainloop()


if __name__ == "__main__":
    main()
