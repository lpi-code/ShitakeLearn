#!/usr/bin/env python3
"""
anki_generator_gui.py — Native GUI application for generating Anki cards from files using ChatGPT
"""

import tkinter as tk
from tkinter import ttk, filedialog, messagebox, scrolledtext
import threading
import os
import sys
from pathlib import Path
import json
import re
from typing import Dict, List, Optional

# Import our modules
from chatgpt_processor import ChatGPTProcessor
from ShitakeLearn.md2anki import parse_markdown, build_deck


class AnkiGeneratorGUI:
    def __init__(self, root):
        self.root = root
        self.root.title("Anki Card Generator")
        self.root.geometry("1200x800")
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
        self.processor = None
        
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
        title_label = ttk.Label(main_frame, text="🤖 Anki Card Generator", 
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
        
        # Auto-refresh models when endpoint changes (set up after UI is complete)
        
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
        options_frame.grid(row=4, column=0, columnspan=3, sticky=(tk.W, tk.E), pady=10)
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
        
        # Add a separator line above the button
        separator = ttk.Separator(main_frame, orient='horizontal')
        separator.grid(row=5, column=0, columnspan=3, sticky=(tk.W, tk.E), pady=10)
        
        # Generate button - make it more prominent
        generate_button = ttk.Button(main_frame, text="🚀 GENERATE CARDS WITH AI", 
                                    command=self.generate_cards)
        generate_button.grid(row=6, column=0, columnspan=3, pady=20, ipady=15, ipadx=20)
        
        # Progress bar
        self.progress = ttk.Progressbar(main_frame, mode='indeterminate')
        self.progress.grid(row=8, column=0, columnspan=3, sticky=(tk.W, tk.E), pady=5)
        
        # Status label
        self.status_label = ttk.Label(main_frame, text="Ready to generate cards")
        self.status_label.grid(row=9, column=0, columnspan=3, pady=5)
        
        # Notebook for tabs
        self.notebook = ttk.Notebook(main_frame)
        self.notebook.grid(row=10, column=0, columnspan=3, sticky=(tk.W, tk.E, tk.N, tk.S), pady=10)
        main_frame.rowconfigure(10, weight=1)
        
        # Preview tab
        self.preview_frame = ttk.Frame(self.notebook)
        self.notebook.add(self.preview_frame, text="📝 Generated Cards")
        
        # Preview text area
        self.preview_text = scrolledtext.ScrolledText(self.preview_frame, wrap=tk.WORD, 
                                                     font=('Consolas', 10))
        self.preview_text.pack(fill=tk.BOTH, expand=True, padx=10, pady=10)
        
        # Edit tab
        self.edit_frame = ttk.Frame(self.notebook)
        self.notebook.add(self.edit_frame, text="✏️ Edit Cards")
        
        # Edit text area
        self.edit_text = scrolledtext.ScrolledText(self.edit_frame, wrap=tk.WORD,
                                                  font=('Consolas', 10))
        self.edit_text.pack(fill=tk.BOTH, expand=True, padx=10, pady=10)
        
        # Actions frame
        actions_frame = ttk.Frame(main_frame)
        actions_frame.grid(row=11, column=0, columnspan=3, pady=10)
        
        # Save and generate buttons
        save_button = ttk.Button(actions_frame, text="💾 Save Markdown", 
                                command=self.save_markdown)
        save_button.pack(side=tk.LEFT, padx=5)
        
        generate_anki_button = ttk.Button(actions_frame, text="🎴 Generate Anki Deck", 
                                         command=self.generate_anki_deck)
        generate_anki_button.pack(side=tk.LEFT, padx=5)
        
        # Configure style (optional)
        try:
            style = ttk.Style()
            style.configure('Accent.TButton', foreground='white', background='#0078d4')
        except:
            pass  # Style configuration failed, continue without custom styling
        
        # Set up auto-refresh for API endpoint changes (after UI is complete)
        self.api_endpoint.trace_add('write', self.on_endpoint_changed)

    def on_endpoint_changed(self, *args):
        """Called when the API endpoint changes"""
        # Auto-refresh models when endpoint changes (with a small delay)
        self.root.after(1000, self.refresh_models)

    def refresh_models(self):
        """Refresh the model list by querying the API endpoint"""
        endpoint = self.api_endpoint.get().strip()
        if not endpoint:
            # For OpenAI, use default models
            default_models = ["gpt-4o", "gpt-4", "gpt-3.5-turbo", "gpt-4-turbo"]
            self.model_combo['values'] = default_models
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
            
            # Try other OpenAI-compatible endpoints
            response = requests.get(endpoint.replace("/chat/completions", "/models"), 
                                  timeout=10, headers={"Authorization": f"Bearer {self.api_key.get()}"})
            if response.status_code == 200:
                data = response.json()
                models = [model['id'] for model in data.get('data', [])]
                if models:
                    self.model_combo['values'] = models
                    if self.model.get() not in models:
                        self.model.set(models[0])
                    messagebox.showinfo("Models Refreshed", f"Loaded {len(models)} models")
                    return
            
            # If no specific API worked, show error
            messagebox.showerror("Error", "Could not fetch models from the endpoint. Make sure the service is running.")
            
        except requests.exceptions.ConnectionError:
            messagebox.showerror("Error", "Could not connect to the API endpoint. Make sure the service is running.")
        except Exception as e:
            messagebox.showerror("Error", f"Failed to refresh models: {e}")

    def browse_file(self):
        """Open file dialog to select input file"""
        filetypes = [
            ("All supported files", "*.pdf *.png *.jpg *.jpeg *.gif *.bmp *.tiff *.pptx *.ppt *.txt *.md *.rtf"),
            ("PDF files", "*.pdf"),
            ("Image files", "*.png *.jpg *.jpeg *.gif *.bmp *.tiff"),
            ("PowerPoint files", "*.pptx *.ppt"),
            ("Text files", "*.txt *.md *.rtf"),
            ("All files", "*.*")
        ]
        
        try:
            filename = filedialog.askopenfilename(
                title="Select file to process",
                filetypes=filetypes
            )
            
            if filename:
                self.selected_file.set(filename)
        except Exception as e:
            messagebox.showerror("Error", f"Failed to open file dialog: {e}")
            # Fallback to simple file selection
            filename = filedialog.askopenfilename(title="Select file to process")
            if filename:
                self.selected_file.set(filename)

    def generate_cards(self):
        """Generate Anki cards using ChatGPT"""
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
        """Generate cards in background thread"""
        try:
            # Initialize processor with custom endpoint if provided
            endpoint = self.api_endpoint.get().strip() if self.api_endpoint.get().strip() else None
            self.processor = ChatGPTProcessor(self.api_key.get(), self.model.get(), endpoint)
            
            # Extract content from file
            content, file_type = self.processor.extract_text_from_file(self.selected_file.get())
            
            # Generate Anki cards
            result = self.processor.generate_anki_cards(
                content,
                file_type,
                self.language.get(),
                self.difficulty.get(),
                self.subject.get() if self.subject.get() else None
            )
            
            # Update UI in main thread
            self.root.after(0, self._generation_complete, result)
            
        except Exception as e:
            self.root.after(0, self._generation_error, str(e))

    def _generation_complete(self, result):
        """Handle successful generation"""
        self.progress.stop()
        
        if result["success"]:
            self.generated_content = result["content"]
            self.preview_text.delete(1.0, tk.END)
            self.preview_text.insert(1.0, self.generated_content)
            self.edit_text.delete(1.0, tk.END)
            self.edit_text.insert(1.0, self.generated_content)
            
            tokens_used = result.get('tokens_used', 'N/A')
            self.status_label.config(text=f"✅ Cards generated successfully! Tokens used: {tokens_used}")
            
            # Switch to preview tab
            self.notebook.select(0)
            
        else:
            self.status_label.config(text="❌ Generation failed")
            messagebox.showerror("Generation Error", result.get("error", "Unknown error"))

    def _generation_error(self, error_message):
        """Handle generation error"""
        self.progress.stop()
        self.status_label.config(text="❌ Generation failed")
        messagebox.showerror("Error", f"Failed to generate cards: {error_message}")

    def save_markdown(self):
        """Save current content as markdown file"""
        if not self.edit_text.get(1.0, tk.END).strip():
            messagebox.showwarning("Warning", "No content to save")
            return
            
        filename = filedialog.asksaveasfilename(
            title="Save markdown file",
            defaultextension=".md",
            filetypes=[("Markdown files", "*.md"), ("All files", "*.*")]
        )
        
        if filename:
            try:
                content = self.edit_text.get(1.0, tk.END)
                with open(filename, 'w', encoding='utf-8') as f:
                    f.write(content)
                messagebox.showinfo("Success", f"Markdown saved to {filename}")
            except Exception as e:
                messagebox.showerror("Error", f"Failed to save file: {e}")

    def generate_anki_deck(self):
        """Generate Anki deck from current content"""
        content = self.edit_text.get(1.0, tk.END).strip()
        if not content:
            messagebox.showwarning("Warning", "No content to generate deck from")
            return
            
        # Parse markdown
        try:
            deck_name, cards = parse_markdown(content)
            if not cards:
                messagebox.showerror("Error", "No valid cards found in content")
                return
                
            # Ask for output filename
            filename = filedialog.asksaveasfilename(
                title="Save Anki deck",
                defaultextension=".apkg",
                filetypes=[("Anki packages", "*.apkg"), ("All files", "*.*")]
            )
            
            if filename:
                # Generate deck
                build_deck(deck_name or "Generated Deck", cards, filename)
                messagebox.showinfo("Success", f"Anki deck saved to {filename}")
                
        except Exception as e:
            messagebox.showerror("Error", f"Failed to generate Anki deck: {e}")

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
    app = AnkiGeneratorGUI(root)
    
    # Handle window closing
    root.protocol("WM_DELETE_WINDOW", app.on_closing)
    
    # Start the GUI
    root.mainloop()


if __name__ == "__main__":
    main()
