#!/usr/bin/env python3
"""
chatgpt_processor.py — Process various file formats and generate Anki cards using ChatGPT API
Supports: PDF, images, PowerPoint, text files, and notes
"""

import argparse
import base64
import json
import os
import sys
from typing import Dict, List, Optional, Tuple
import requests
from pathlib import Path

# For file processing
try:
    import fitz  # PyMuPDF for PDF
    PDF_SUPPORT = True
except ImportError:
    PDF_SUPPORT = False
    print("Warning: PyMuPDF not installed. PDF processing disabled.")

try:
    from PIL import Image
    PIL_SUPPORT = True
except ImportError:
    PIL_SUPPORT = False
    print("Warning: Pillow not installed. Image processing disabled.")

try:
    import pptx  # python-pptx for PowerPoint
    PPTX_SUPPORT = True
except ImportError:
    PPTX_SUPPORT = False
    print("Warning: python-pptx not installed. PowerPoint processing disabled.")

try:
    import pytesseract  # OCR for images
    OCR_SUPPORT = True
except ImportError:
    OCR_SUPPORT = False
    print("Warning: pytesseract not installed. OCR processing disabled.")


class ChatGPTProcessor:
    def __init__(self, api_key: str, model: str = "gpt-4o", api_endpoint: str = None):
        self.api_key = api_key
        self.model = model
        
        # Support for custom API endpoints (like local LLMs)
        if api_endpoint:
            self.base_url = api_endpoint
        else:
            self.base_url = "https://api.openai.com/v1/chat/completions"
        
        self.headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json"
        }

    def extract_text_from_file(self, file_path: str) -> Tuple[str, str]:
        """Extract text content from various file formats"""
        file_path = Path(file_path)
        file_extension = file_path.suffix.lower()
        
        if file_extension == '.pdf':
            return self._extract_from_pdf(file_path)
        elif file_extension in ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.tiff']:
            return self._extract_from_image(file_path)
        elif file_extension in ['.pptx', '.ppt']:
            return self._extract_from_powerpoint(file_path)
        elif file_extension in ['.txt', '.md', '.rtf']:
            return self._extract_from_text(file_path)
        else:
            raise ValueError(f"Unsupported file format: {file_extension}")

    def _extract_from_pdf(self, file_path: Path) -> Tuple[str, str]:
        """Extract text from PDF file"""
        if not PDF_SUPPORT:
            raise Exception("PDF processing not available. Install PyMuPDF with: pip install PyMuPDF")
        
        try:
            import fitz
            doc = fitz.open(file_path)
            text = ""
            for page_num in range(doc.page_count):
                page = doc.load_page(page_num)
                text += f"\n--- Page {page_num + 1} ---\n"
                text += page.get_text()
            doc.close()
            return text, "PDF document"
        except Exception as e:
            raise Exception(f"Error processing PDF: {e}")

    def _extract_from_image(self, file_path: Path) -> Tuple[str, str]:
        """Extract text from image using OCR"""
        if not PIL_SUPPORT or not OCR_SUPPORT:
            raise Exception("Image processing not available. Install Pillow and pytesseract with: pip install Pillow pytesseract")
        
        try:
            from PIL import Image
            import pytesseract
            
            image = Image.open(file_path)
            # Convert to RGB if necessary
            if image.mode != 'RGB':
                image = image.convert('RGB')
            
            # Use OCR to extract text
            text = pytesseract.image_to_string(image, lang='eng+fra')
            return text, f"Image file: {file_path.name}"
        except Exception as e:
            raise Exception(f"Error processing image: {e}")

    def _extract_from_powerpoint(self, file_path: Path) -> Tuple[str, str]:
        """Extract text from PowerPoint file"""
        if not PPTX_SUPPORT:
            raise Exception("PowerPoint processing not available. Install python-pptx with: pip install python-pptx")
        
        try:
            import pptx
            prs = pptx.Presentation(file_path)
            text = ""
            for slide_num, slide in enumerate(prs.slides, 1):
                text += f"\n--- Slide {slide_num} ---\n"
                for shape in slide.shapes:
                    if hasattr(shape, "text") and shape.text.strip():
                        text += shape.text + "\n"
            return text, f"PowerPoint presentation: {file_path.name}"
        except Exception as e:
            raise Exception(f"Error processing PowerPoint: {e}")

    def _extract_from_text(self, file_path: Path) -> Tuple[str, str]:
        """Extract text from text file"""
        try:
            with open(file_path, 'r', encoding='utf-8') as f:
                text = f.read()
            return text, f"Text file: {file_path.name}"
        except Exception as e:
            raise Exception(f"Error processing text file: {e}")

    def generate_anki_cards(self, content: str, file_type: str, language: str = "French", 
                          difficulty: str = "beginner", subject: str = None) -> Dict:
        """Generate Anki cards using ChatGPT API"""
        
        prompt = f"""
You are an expert language teacher and Anki card creator. I will provide you with content from a {file_type} and you need to create effective Anki flashcards in a specific markdown format.

Content to analyze:
{content}

Please create Anki cards following this exact format:

# {subject or "Generated Deck"}

Type: basic
Tags: {language.lower()} {difficulty} {subject.lower() if subject else "vocabulary"}
Front:
[Question or prompt in {language}]
---
Back:
[Answer with detailed explanation]
[Optional: Mnemo: memory aid]
[Optional: Example: usage example]

===

[Continue with more cards...]

Guidelines:
1. Create 8-15 high-quality cards from the content
2. Use appropriate card types: basic, reversed, or cloze
3. For language learning, focus on vocabulary, grammar, and practical usage
4. Include memory aids (Mnemo) when helpful
5. Add examples for better understanding
6. Use appropriate tags for organization
7. Make questions clear and answers comprehensive
8. For cloze cards, use {{c1::text}} format for blanks

Card types:
- basic: Simple Q&A
- reversed: Creates both directions automatically  
- cloze: Fill-in-the-blank with {{c1::hidden text}}

Generate cards now:
"""

        payload = {
            "model": self.model,
            "messages": [
                {
                    "role": "system",
                    "content": "You are an expert language teacher specializing in creating effective Anki flashcards for language learning."
                },
                {
                    "role": "user", 
                    "content": prompt
                }
            ],
            "max_tokens": 4000,
            "temperature": 0.7
        }
        
        # Add compatibility for different API formats
        if "ollama" in self.base_url.lower() or "localhost" in self.base_url.lower():
            # Ollama and local LLMs might need different formatting
            payload["stream"] = False
            # Remove max_tokens if it causes issues
            if "ollama" in self.base_url.lower():
                payload.pop("max_tokens", None)

        try:
            response = requests.post(self.base_url, headers=self.headers, json=payload, timeout=60)
            response.raise_for_status()
            
            result = response.json()
            generated_content = result['choices'][0]['message']['content']
            
            return {
                "success": True,
                "content": generated_content,
                "tokens_used": result.get('usage', {}).get('total_tokens', 0),
                "model": self.model
            }
            
        except requests.exceptions.RequestException as e:
            error_msg = f"API request failed: {e}"
            
            # Add specific guidance for common local LLM errors
            if "400" in str(e):
                error_msg += "\n\n💡 Common fixes for 400 Bad Request:"
                error_msg += "\n- Check if the model name is correct"
                error_msg += "\n- Verify the API endpoint URL"
                error_msg += "\n- Make sure the service is running"
                if "ollama" in self.base_url.lower():
                    error_msg += "\n- Try: ollama pull llama2"
                elif "lm-studio" in self.base_url.lower():
                    error_msg += "\n- Check if LM Studio server is running"
            
            return {
                "success": False,
                "error": error_msg,
                "content": None
            }
        except Exception as e:
            return {
                "success": False,
                "error": f"Unexpected error: {e}",
                "content": None
            }

    def save_generated_content(self, content: str, output_path: str):
        """Save generated markdown content to file"""
        try:
            with open(output_path, 'w', encoding='utf-8') as f:
                f.write(content)
            return True
        except Exception as e:
            print(f"Error saving file: {e}")
            return False


def main():
    parser = argparse.ArgumentParser(description="Generate Anki cards from files using ChatGPT or compatible APIs")
    parser.add_argument("file_path", help="Path to input file (PDF, image, PowerPoint, text)")
    parser.add_argument("--api-key", required=True, help="API key (OpenAI or compatible service)")
    parser.add_argument("--output", "-o", help="Output markdown file path")
    parser.add_argument("--language", default="French", help="Target language for cards")
    parser.add_argument("--difficulty", default="beginner", help="Difficulty level")
    parser.add_argument("--subject", help="Subject/topic for the cards")
    parser.add_argument("--model", default="gpt-4o", help="Model to use (e.g., gpt-4o, llama-2, etc.)")
    parser.add_argument("--api-endpoint", help="Custom API endpoint URL (for local LLMs or other services)")
    
    args = parser.parse_args()
    
    if not os.path.exists(args.file_path):
        print(f"❌ File not found: {args.file_path}")
        sys.exit(1)
    
    # Initialize processor
    processor = ChatGPTProcessor(args.api_key, args.model, args.api_endpoint)
    
    try:
        print(f"📄 Processing file: {args.file_path}")
        
        # Extract content from file
        content, file_type = processor.extract_text_from_file(args.file_path)
        print(f"✅ Extracted content from {file_type}")
        print(f"📝 Content length: {len(content)} characters")
        
        # Generate Anki cards
        print("🤖 Generating Anki cards with ChatGPT...")
        result = processor.generate_anki_cards(
            content, 
            file_type, 
            args.language, 
            args.difficulty, 
            args.subject
        )
        
        if result["success"]:
            print("✅ Cards generated successfully!")
            print(f"🔢 Tokens used: {result.get('tokens_used', 'N/A')}")
            
            # Save output
            output_path = args.output or f"generated_cards_{Path(args.file_path).stem}.md"
            if processor.save_generated_content(result["content"], output_path):
                print(f"💾 Saved to: {output_path}")
            else:
                print("❌ Failed to save output file")
                
        else:
            print(f"❌ Error: {result['error']}")
            sys.exit(1)
            
    except Exception as e:
        print(f"❌ Error: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()
