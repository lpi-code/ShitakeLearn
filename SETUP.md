# Anki Card Generator Setup Guide

This guide will help you set up the Anki Card Generator system that creates flashcards from various file formats using ChatGPT API.

## 🚀 Quick Start

### Prerequisites

1. **Python 3.8+** installed on your system
2. **OpenAI API Key** - Get one from [OpenAI Platform](https://platform.openai.com/api-keys)

### Installation

1. **Clone or download this repository**
   ```bash
   cd /path/to/ShitakeLearn
   ```

2. **Create a virtual environment (recommended)**
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

3. **Install dependencies**
   ```bash
   pip install -r requirements.txt
   ```

4. **Install Tesseract OCR (for image processing)**
   
   **macOS (using Homebrew):**
   ```bash
   brew install tesseract
   ```
   
   **Ubuntu/Debian:**
   ```bash
   sudo apt-get install tesseract-ocr
   ```
   
   **Windows:**
   - Download from [GitHub releases](https://github.com/UB-Mannheim/tesseract/wiki)
   - Install and add to PATH

## 📱 Usage

### GUI Application (Recommended)

1. **Start the GUI application**
   ```bash
   python anki_generator_gui.py
   ```

2. **Configure the application:**
   - Enter your OpenAI API key
   - Select a file (PDF, image, PowerPoint, or text file)
   - Choose language, difficulty, and subject
   - Click "🚀 Generate Cards"

3. **Review and edit cards:**
   - View generated cards in the "📝 Generated Cards" tab
   - Edit cards in the "✏️ Edit Cards" tab
   - Save as markdown or generate Anki deck directly

### Command Line Interface

1. **Generate cards from a file**
   ```bash
   python chatgpt_processor.py your_file.pdf --api-key YOUR_API_KEY --language French --difficulty beginner
   ```

2. **Convert markdown to Anki deck**
   ```bash
   python ShitakeLearn/md2anki.py generated_cards.md -o my_deck.apkg
   ```

## 📁 Supported File Formats

| Format | Extension | Processing Method |
|--------|-----------|-------------------|
| PDF | `.pdf` | PyMuPDF text extraction |
| Images | `.png`, `.jpg`, `.jpeg`, `.gif`, `.bmp`, `.tiff` | OCR with Tesseract |
| PowerPoint | `.pptx`, `.ppt` | python-pptx text extraction |
| Text | `.txt`, `.md`, `.rtf` | Direct text reading |

## 🎯 Features

### ChatGPT Integration
- **Smart content analysis** - Understands context and generates relevant cards
- **Multiple card types** - Basic, reversed, and cloze cards
- **Memory aids** - Automatic mnemonic generation
- **Examples** - Contextual usage examples
- **Tagging** - Automatic categorization

### GUI Features
- **File browser** - Easy file selection with format filtering
- **Real-time preview** - See generated cards immediately
- **Live editing** - Modify cards before generating deck
- **Settings persistence** - Remembers your preferences
- **Progress tracking** - Visual feedback during generation

### Card Types Supported
- **Basic** - Simple question and answer
- **Reversed** - Creates both directions automatically
- **Cloze** - Fill-in-the-blank with `{{c1::hidden text}}`

## ⚙️ Configuration

### API Settings
- **Model options**: `gpt-4o`, `gpt-4`, `gpt-3.5-turbo`
- **Language support**: French, English, Spanish, German, Italian, Portuguese, Chinese, Japanese
- **Difficulty levels**: beginner, intermediate, advanced

### File Processing
- **PDF**: Extracts text from all pages
- **Images**: Uses OCR to extract text content
- **PowerPoint**: Extracts text from all slides
- **Text files**: Direct content reading with encoding detection

## 🛠️ Troubleshooting

### Common Issues

1. **"No module named 'fitz'"**
   ```bash
   pip install PyMuPDF
   ```

2. **"Tesseract not found"**
   - Install Tesseract OCR (see installation section)
   - Add to system PATH if needed

3. **API Key errors**
   - Verify your OpenAI API key is correct
   - Check you have sufficient credits
   - Ensure the API key has the right permissions

4. **File processing errors**
   - Check file format is supported
   - Ensure file is not corrupted
   - Try with a smaller file first

### Performance Tips

1. **Large files**: Split large documents into smaller sections
2. **Images**: Use high-contrast, clear images for better OCR
3. **API costs**: Monitor token usage in the status bar
4. **Memory**: Close other applications when processing large files

## 📖 Examples

### Example 1: Processing a PDF
```bash
python chatgpt_processor.py lesson.pdf --api-key sk-... --language French --subject "vocabulary" --output french_cards.md
```

### Example 2: Processing an image
```bash
python chatgpt_processor.py whiteboard.jpg --api-key sk-... --language English --difficulty intermediate
```

### Example 3: Converting to Anki
```bash
python ShitakeLearn/md2anki.py french_cards.md -o "French Vocabulary.apkg"
```

## 🔧 Advanced Usage

### Custom Prompts
You can modify the ChatGPT prompt in `chatgpt_processor.py` to customize the card generation style.

### Batch Processing
Create a script to process multiple files:
```python
import os
from chatgpt_processor import ChatGPTProcessor

processor = ChatGPTProcessor("your-api-key")
for file in os.listdir("input_folder/"):
    if file.endswith(".pdf"):
        result = processor.generate_anki_cards(file, "PDF", "French", "beginner")
        # Process result...
```

### Integration with Existing Workflows
The generated markdown files can be easily integrated into existing documentation workflows or version control systems.

## 📄 License

This project is licensed under the same terms as the original ShitakeLearn project.

## 🤝 Contributing

Feel free to submit issues and enhancement requests! The system is designed to be extensible and easy to modify.

