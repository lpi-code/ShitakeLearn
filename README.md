# ShitakeLearn - AI-Powered Anki Card Generator

A comprehensive system that generates beautiful Anki flashcards from various file formats using ChatGPT API, with a native GUI for easy use and a powerful markdown-to-Anki converter.

## Features

### 🤖 AI-Powered Generation
- **Multiple LLM Support**: OpenAI, local LLMs (Ollama, LM Studio), and any OpenAI-compatible API
- **Smart Content Analysis**: AI understands context and creates relevant flashcards
- **Multiple Languages**: Support for French, English, Spanish, German, and more
- **Automatic Mnemonics**: AI generates memory aids and examples
- **Privacy Options**: Use local LLMs to keep your data private

### 🎨 Beautiful Cards
- **Multiple Card Types**: Basic, Reversed, and Cloze (fill-in-the-blank) cards
- **Modern Styling**: Beautiful CSS with gradients, shadows, and responsive design
- **Mnemonic Support**: Special formatting for memory aids with brain emoji
- **Tag Support**: Organize cards with custom tags
- **Markdown Support**: Full Markdown syntax including tables, code blocks, and more

### 🖥️ User-Friendly Interface
- **Native GUI**: Easy-to-use desktop application with file browser
- **Live Preview**: See generated cards immediately
- **Edit & Validate**: Modify cards before generating final deck
- **Batch Processing**: Process multiple files efficiently

## Quick Start

### Installation

1. Clone this repository
2. Install dependencies:
```bash
pip install -r requirements.txt
```

3. Install Tesseract OCR (for image processing):
   - **macOS**: `brew install tesseract`
   - **Ubuntu**: `sudo apt-get install tesseract-ocr`
   - **Windows**: Download from [GitHub releases](https://github.com/UB-Mannheim/tesseract/wiki)

### Usage

#### 🖥️ GUI Application (Recommended)
```bash
python launcher.py
# or directly:
python anki_generator_gui.py
```

#### 💻 Command Line
```bash
# Generate cards from any file
python chatgpt_processor.py document.pdf --api-key YOUR_API_KEY --language French

# Convert markdown to Anki deck
python launcher.py convert cards.md -o deck.apkg
```

#### 🚀 Demo
```bash
export OPENAI_API_KEY="your-api-key"
python demo.py
```

## 📁 Supported File Formats

| Format | Extensions | Processing Method |
|--------|------------|-------------------|
| **PDF** | `.pdf` | Text extraction with PyMuPDF |
| **Images** | `.png`, `.jpg`, `.jpeg`, `.gif`, `.bmp`, `.tiff` | OCR with Tesseract |
| **PowerPoint** | `.pptx`, `.ppt` | Text extraction from slides |
| **Text** | `.txt`, `.md`, `.rtf` | Direct text reading |

## 🎯 Workflow

1. **Select File**: Choose any supported file format
2. **Configure**: Set language, difficulty, and subject
3. **Generate**: AI analyzes content and creates flashcards
4. **Review**: Preview and edit generated cards
5. **Export**: Save as markdown or generate Anki deck

### Command Line Options

- `-o, --output`: Output .apkg path (default: <deck_name>.apkg)
- `--deck`: Deck name (overrides top-level '# Heading')

## Markdown Format

### Basic Structure

```markdown
# Deck Title

Type: basic
Tags: language vocabulary
Front:
**Question** or prompt
---
Back:
**Answer** with details

===

Type: reversed
Tags: language grammar
Front:
What does "hello" mean?
---
Back:
**Hello** - a greeting

===

Type: cloze
Tags: language pattern
Front:
Use the rule: {{c1::N < 10 → N + 个 + 多 + 小时}}
---
Back:
小贴士：  
- Petit nombre fragile → **个** comme béquille.
```

### Card Types

1. **Basic**: Single direction front-to-back
2. **Reversed**: Automatically creates both directions
3. **Cloze**: Fill-in-the-blank with `{{c1::answer}}` syntax

### Special Formatting

- **Mnemonic devices**: Use `Mnemo:` or `Mnémo:` for dedicated mnemonic field with brain styling
- **Examples**: Use `Example:` or `Ex:` for dedicated example field with lightbulb styling
- **Hidden hints**: Use `<hidden title="Hint">content</hidden>` for collapsible hints
- **Code**: Inline `code` and code blocks
- **Tables**: Full table support
- **Lists**: Bulleted and numbered lists
- **Blockquotes**: Styled quote blocks

## LLM Prompt Examples

### For Language Learning

```
Create Anki flashcards in the following format for learning Chinese vocabulary. Use the markdown structure below:

# Chinese Vocabulary Deck

For each word/phrase, create cards with:
- Type: basic (for simple Q&A) or reversed (for bidirectional learning)
- Tags: relevant categories like "cn", "vocabulary", "beginner"
- Front: The question or prompt
- Back: The answer with pronunciation, meaning, and example

Format:
Type: basic
Tags: cn vocabulary beginner
Front:
How do you say "hello" in Chinese?
---
Back:
**你好** (nǐ hǎo)  
A common greeting in Chinese.

Mnemo: Think of "knee how" - you bend your knee to say hello politely.

<hidden title="Cultural Note">
In Chinese culture, it's polite to bow slightly when greeting someone, similar to bending your knee.
</hidden>

===

Create 10 cards for basic Chinese greetings and common phrases.
```

### For Technical Concepts

```
Generate Anki flashcards for Python programming concepts using this format:

# Python Programming Fundamentals

For each concept, create:
- Type: cloze for fill-in-the-blank, basic for Q&A, or reversed for bidirectional
- Tags: "python", "programming", difficulty level
- Front: Question or incomplete statement
- Back: Complete answer with examples

Format:
Type: cloze
Tags: python syntax beginner
Front:
In Python, to create a list you use {{c1::square brackets []}}.
Example: {{c2::my_list = [1, 2, 3]}}
---
Back:
**Lists in Python:**
- Created with square brackets `[]`
- Can contain mixed data types
- Are mutable (can be modified)

Mnemo: Lists are like shopping baskets - you put items in square brackets!

===

Create 15 cards covering Python basics: variables, data types, control structures, and functions.
```

### For History/Geography

```
Create Anki flashcards for World War II history using this format:

# World War II - Key Events

For each event, create:
- Type: basic or reversed
- Tags: "history", "ww2", "dates", "people"
- Front: Question about the event
- Back: Detailed answer with context

Format:
Type: basic
Tags: history ww2 dates
Front:
When did World War II begin and end?
---
Back:
**World War II Timeline:**
- **Started**: September 1, 1939 (Germany invades Poland)
- **Ended**: September 2, 1945 (Japan surrenders)
- **Duration**: 6 years and 1 day

Mnemo: 1939-1945 - "19-45" sounds like "one war, four-five years"

===

Create 20 cards covering major battles, key figures, and important dates of WWII.
```

### For Science/Math

```
Generate Anki flashcards for chemistry concepts using this format:

# Chemistry Fundamentals

For each concept, create:
- Type: cloze for formulas, basic for concepts, reversed for definitions
- Tags: "chemistry", "formulas", "elements", difficulty
- Front: Question or incomplete formula
- Back: Complete answer with explanation

Format:
Type: cloze
Tags: chemistry formulas basic
Front:
The chemical formula for water is {{c1::H₂O}}.
This means {{c2::2 hydrogen atoms}} and {{c3::1 oxygen atom}}.
---
Back:
**Water (H₂O):**
- **Formula**: H₂O
- **Composition**: 2 hydrogen atoms, 1 oxygen atom
- **Type**: Covalent compound
- **Properties**: Polar, universal solvent

Mnemo: H₂O - "H to O" or "H-two-O" - two H's holding hands with one O

===

Create 25 cards covering basic chemistry: elements, compounds, reactions, and periodic table.
```

## Advanced Features

### Mnemonic Formatting

Use `Mnemo:` or `Mnémo:` to create specially formatted memory aids:

```markdown
Back:
**Answer** with details

Mnemo: Your memory trick here with **bold** for emphasis

Example: A practical example showing how to use this concept.

<hidden title="Hint">
Additional helpful information that can be revealed by clicking the button.
</hidden>
```

### Card Fields

Each card now includes dedicated fields:
- **Front**: The question or prompt
- **Back**: The main answer
- **Mnemonic**: Memory aids (automatically extracted from `Mnemo:` or `Mnémo:`)
- **Example**: Practical examples (automatically extracted from `Example:` or `Ex:`)

### Custom Styling

The script includes beautiful CSS with:
- Gradient backgrounds
- Shadow effects
- Responsive design
- Special formatting for code, tables, and quotes
- Brain emoji (🧠) for mnemonics
- Lightbulb emoji (💡) for examples

### Tag Organization

Use descriptive tags to organize your cards:
- Language: `cn`, `fr`, `es`, `de`
- Subject: `vocabulary`, `grammar`, `history`, `science`
- Difficulty: `beginner`, `intermediate`, `advanced`
- Type: `dates`, `formulas`, `concepts`

## Examples

See `examples/cards.md` for a complete example with all card types and formatting options.

## Contributing

Feel free to submit issues and enhancement requests!

## License

MIT License - see LICENSE file for details.