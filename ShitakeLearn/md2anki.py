#!/usr/bin/env python3
"""
md2anki.py — Convert a Markdown file into an Anki .apkg deck.
Supports per-card types: basic | reversed | cloze

Usage:
  python md2anki.py cards.md -o deck.apkg
  python md2anki.py cards.md -o deck.apkg --deck "My Deck Name"

Install deps:
  pip install genanki markdown
"""

import argparse
import hashlib
import os
import re
import sys
from typing import List, Tuple, Dict

import genanki
import markdown


CARD_SPLIT = re.compile(r'^\s*===\s*$', re.MULTILINE)
SECTION_SPLIT = re.compile(r'^\s*---\s*$', re.MULTILINE)
FRONT_LABEL = re.compile(r'^\s*Front:\s*$', re.IGNORECASE)
BACK_LABEL  = re.compile(r'^\s*Back:\s*$', re.IGNORECASE)
TAGS_LABEL  = re.compile(r'^\s*Tags?\s*:\s*(.+)$', re.IGNORECASE)
TYPE_LABEL  = re.compile(r'^\s*Type\s*:\s*(\w+)\s*$', re.IGNORECASE)

VALID_TYPES = {"basic", "reversed", "cloze"}

ANKI_CSS = r"""
.card {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji";
  font-size: 18px;
  line-height: 1.6;
  text-align: left;
  padding: 28px;
  background: linear-gradient(135deg, #f8fafc 0%, #ffffff 100%);
  border-radius: 12px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
  border: 1px solid rgba(226, 232, 240, 0.8);
  color: #1e293b;
  min-height: 120px;
}

.card h1, .card h2, .card h3, .card h4, .card h5, .card h6 { 
  margin: 0.6em 0 0.4em 0; 
  font-weight: 700;
  color: #0f172a;
  line-height: 1.3;
}

.card h1 { font-size: 1.5em; border-bottom: 2px solid #e2e8f0; padding-bottom: 0.3em; }
.card h2 { font-size: 1.3em; color: #475569; }
.card h3 { font-size: 1.2em; color: #64748b; }

.card p { 
  margin: 0.6em 0; 
  color: #334155;
  font-weight: 400;
}

.card strong, .card b { 
  font-weight: 700; 
  color: #0f172a;
  background: linear-gradient(120deg, #fbbf24 0%, #f59e0b 100%);
  background-clip: text;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}

.card em, .card i { 
  font-style: italic; 
  color: #64748b;
  font-weight: 500;
}

.card blockquote { 
  margin: 1em 0; 
  padding: 1em 1.2em; 
  border-left: 4px solid #3b82f6; 
  background: linear-gradient(135deg, #eff6ff 0%, #f0f9ff 100%);
  border-radius: 8px;
  box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.1);
  position: relative;
}

.card blockquote::before {
  content: '"';
  font-size: 3em;
  color: #3b82f6;
  position: absolute;
  top: -0.1em;
  left: 0.2em;
  opacity: 0.3;
  font-family: Georgia, serif;
}

.card code { 
  font-family: 'SF Mono', 'Monaco', 'Inconsolata', 'Roboto Mono', 'Source Code Pro', monospace; 
  background: linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%);
  border-radius: 6px; 
  padding: 0.2em 0.5em; 
  font-size: 0.9em;
  color: #dc2626;
  font-weight: 600;
  border: 1px solid #cbd5e1;
}

.card pre { 
  font-family: 'SF Mono', 'Monaco', 'Inconsolata', 'Roboto Mono', 'Source Code Pro', monospace;
  background: linear-gradient(135deg, #1e293b 0%, #334155 100%);
  color: #f1f5f9;
  border-radius: 8px; 
  padding: 1em 1.2em; 
  margin: 1em 0;
  overflow-x: auto;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
  border: 1px solid #475569;
}

.card pre code {
  background: none;
  color: inherit;
  padding: 0;
  border: none;
  font-weight: normal;
}

.card ul, .card ol { 
  margin: 0.8em 0; 
  padding-left: 1.5em;
}

.card li { 
  margin: 0.4em 0; 
  color: #334155;
}

.card ul li::marker {
  color: #3b82f6;
  font-weight: bold;
}

.card table { 
  border-collapse: collapse; 
  margin: 1em 0; 
  width: 100%;
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.1);
}

.card table th, .card table td { 
  border: 1px solid #e2e8f0; 
  padding: 12px 16px; 
  text-align: left;
}

.card table th { 
  background: linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%);
  color: white;
  font-weight: 600;
  font-size: 0.9em;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.card table td {
  background: #ffffff;
  color: #334155;
}

.card table tr:nth-child(even) td {
  background: #f8fafc;
}

hr { 
  border: none; 
  height: 2px;
  background: linear-gradient(90deg, transparent 0%, #e2e8f0 20%, #3b82f6 50%, #e2e8f0 80%, transparent 100%);
  margin: 1.5em 0; 
  border-radius: 1px;
}

#answer {
  border-top: 2px solid #3b82f6;
  margin-top: 1em;
  padding-top: 1em;
  background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%);
  border-radius: 8px;
  padding: 1em;
  margin: 1em -0.5em 0 -0.5em;
  box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.1);
}

.pill { 
  display: inline-block; 
  padding: 0.3em 0.8em; 
  border-radius: 20px; 
  font-size: 0.85em; 
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  box-shadow: 0 2px 4px 0 rgba(0, 0, 0, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.2);
}

.pill-green { 
  background: linear-gradient(135deg, #10b981 0%, #059669 100%);
  color: white;
}

.pill-red { 
  background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
  color: white;
}

.pill-blue { 
  background: linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%);
  color: white;
}

.pill-yellow {
  background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
  color: white;
}

.pill-purple {
  background: linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%);
  color: white;
}

/* Cloze styling */
.cloze {
  background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%);
  color: #92400e;
  font-weight: 700;
  padding: 0.2em 0.4em;
  border-radius: 4px;
  border: 2px solid #f59e0b;
  box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.1);
}

/* Mnemonic styling */
.mnemo {
  background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%);
  border-left: 4px solid #0ea5e9;
  border-radius: 8px;
  padding: 1em 1.2em;
  margin: 0.8em 0;
  box-shadow: 0 2px 4px 0 rgba(0, 0, 0, 0.1);
  position: relative;
  font-style: italic;
  color: #0c4a6e;
}

.mnemo::before {
  content: "🧠";
  position: absolute;
  top: 0.5em;
  right: 0.8em;
  font-size: 1.2em;
  opacity: 0.7;
}

.mnemo strong {
  color: #0369a1;
  font-weight: 700;
  background: none;
  -webkit-text-fill-color: unset;
}

/* Example styling */
.example {
  background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
  border-left: 4px solid #22c55e;
  border-radius: 8px;
  padding: 1em 1.2em;
  margin: 0.8em 0;
  box-shadow: 0 2px 4px 0 rgba(0, 0, 0, 0.1);
  position: relative;
  color: #166534;
}

.example::before {
  content: "💡";
  position: absolute;
  top: 0.5em;
  right: 0.8em;
  font-size: 1.2em;
  opacity: 0.7;
}

.example strong {
  color: #15803d;
  font-weight: 700;
  background: none;
  -webkit-text-fill-color: unset;
}

/* Hidden hint styling */
.hint-container {
  margin: 1em 0;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.1);
}

.hint-button {
  width: 100%;
  background: linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%);
  border: none;
  padding: 0.8em 1em;
  font-size: 0.9em;
  font-weight: 600;
  color: #475569;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: space-between;
  text-align: left;
}

.hint-button:hover {
  background: linear-gradient(135deg, #e2e8f0 0%, #cbd5e1 100%);
  color: #334155;
}

.hint-button:focus {
  outline: 2px solid #3b82f6;
  outline-offset: -2px;
}

.hint-icon {
  transition: transform 0.2s ease;
  font-size: 1.1em;
}

.hint-icon.rotated {
  transform: rotate(180deg);
}

.hint-content {
  display: none;
  padding: 1em 1.2em;
  background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%);
  border-top: 1px solid #f59e0b;
  color: #92400e;
  font-style: italic;
}

.hint-content.show {
  display: block;
}

.hint-content strong {
  color: #b45309;
  font-weight: 700;
  background: none;
  -webkit-text-fill-color: unset;
}

/* Responsive design */
@media (max-width: 600px) {
  .card {
    padding: 20px;
    font-size: 16px;
  }
  
  .card h1 { font-size: 1.3em; }
  .card h2 { font-size: 1.2em; }
  .card h3 { font-size: 1.1em; }
}

"""

def hash_id(text: str) -> int:
    """Deterministic integer for deck/model IDs from text."""
    h = hashlib.sha256(text.encode("utf-8")).hexdigest()[:8]
    return int(h, 16)

def parse_markdown(md_text: str) -> Tuple[str, List[Dict]]:
    """
    Returns (deck_name, cards)

    Each card dict keys:
      type: 'basic' | 'reversed' | 'cloze'
      front_md: str
      back_md: str (Extra for cloze; optional)
      tags: list[str]
    """
    lines = md_text.strip().splitlines()
    deck_name = None
    if lines and lines[0].lstrip().startswith("# "):
        deck_name = lines[0].lstrip()[2:].strip()

    raw_cards = [block.strip() for block in CARD_SPLIT.split(md_text)]
    cards: List[Dict] = []

    for block in raw_cards:
        if not block:
            continue

        # Skip if this block is just the H1 title
        if block.strip().startswith("# "):
            continue

        # Type (default: basic)
        ctype = "basic"
        for ln in block.splitlines():
            m = TYPE_LABEL.match(ln)
            if m:
                cand = m.group(1).lower()
                if cand in VALID_TYPES:
                    ctype = cand
                break

        # Tags
        tags: List[str] = []
        tag_match = TAGS_LABEL.search(block)
        if tag_match:
            tag_str = tag_match.group(1).strip()
            tags = [t.strip() for t in re.split(r'[,\s]+', tag_str) if t.strip()]

        # Remove Type: line from block
        block = TYPE_LABEL.sub("", block).strip()
        
        # Remove Tags: line from block
        block = TAGS_LABEL.sub("", block).strip()

        # Split Front/Back with '---' or fallback to labels anywhere
        sections = [s.strip() for s in SECTION_SPLIT.split(block, maxsplit=1)]
        if len(sections) != 2:
            front_md, back_md = extract_front_back_loose(block)
        else:
            front_md = strip_label(sections[0], FRONT_LABEL)
            back_md  = strip_label(sections[1], BACK_LABEL)
        
        # Clean up any remaining labels from front and back content
        front_md = clean_content(front_md)
        back_md = clean_content(back_md)

        # Extract mnemonic and example from back content
        mnemonic_md = ""
        example_md = ""
        
        # Look for mnemonic patterns
        mnemo_pattern = r'(?:Mnemo|Mnémo)\s*:\s*(.+?)(?=\n\n|\n<hidden|$)'
        mnemo_match = re.search(mnemo_pattern, back_md, re.IGNORECASE | re.DOTALL)
        if mnemo_match:
            mnemonic_md = mnemo_match.group(1).strip()
            # Remove mnemonic from back content
            back_md = re.sub(mnemo_pattern, '', back_md, flags=re.IGNORECASE | re.DOTALL).strip()
        
        # Look for example patterns (Example: or Ex:)
        example_pattern = r'(?:Example|Ex)\s*:\s*(.+?)(?=\n\n|\n<hidden|$)'
        example_match = re.search(example_pattern, back_md, re.IGNORECASE | re.DOTALL)
        if example_match:
            example_md = example_match.group(1).strip()
            # Remove example from back content
            back_md = re.sub(example_pattern, '', back_md, flags=re.IGNORECASE | re.DOTALL).strip()

        if not front_md.strip():
            continue  # invalid card

        cards.append({
            "type": ctype,
            "front_md": front_md.strip(),
            "back_md": back_md.strip(),
            "mnemonic_md": mnemonic_md,
            "example_md": example_md,
            "tags": tags,
        })

    return deck_name, cards

def strip_label(text: str, pattern: re.Pattern) -> str:
    lines = text.splitlines()
    if lines and pattern.match(lines[0]):
        return "\n".join(lines[1:]).strip()
    return text.strip()

def clean_content(text: str) -> str:
    """Remove any remaining Type:, Tags:, Front:, Back: labels from content."""
    lines = text.splitlines()
    cleaned_lines = []
    
    for line in lines:
        # Skip lines that are just labels
        if (TYPE_LABEL.match(line.strip()) or 
            TAGS_LABEL.match(line.strip()) or 
            FRONT_LABEL.match(line.strip()) or 
            BACK_LABEL.match(line.strip())):
            continue
        cleaned_lines.append(line)
    
    return "\n".join(cleaned_lines).strip()

def extract_front_back_loose(block: str) -> Tuple[str, str]:
    front_pos = back_pos = None
    lines = block.splitlines()
    for i, ln in enumerate(lines):
        if front_pos is None and FRONT_LABEL.match(ln):
            front_pos = i
        elif back_pos is None and BACK_LABEL.match(ln):
            back_pos = i
    if front_pos is not None and back_pos is not None and front_pos < back_pos:
        return ("\n".join(lines[front_pos+1:back_pos]).strip(),
                "\n".join(lines[back_pos+1:]).strip())
    return "", ""

def build_models(deck_name: str):
    deck_id  = hash_id("deck:" + deck_name)
    
    # Basic model (single direction)
    basic_model = genanki.Model(
        hash_id("model:Markdown Basic"),
        "Markdown Basic",
        fields=[
            {"name": "Front"}, 
            {"name": "Back"}, 
            {"name": "Mnemonic"}, 
            {"name": "Example"}
        ],
        templates=[{
            "name": "Card",
            "qfmt": "{{Front}}",
            "afmt": "{{Front}}<hr id='answer'>{{Back}}{{#Mnemonic}}<div class=\"mnemo\">{{Mnemonic}}</div>{{/Mnemonic}}{{#Example}}<div class=\"example\">{{Example}}</div>{{/Example}}<script>function toggleHint(hintId) { const content = document.getElementById(hintId); const button = content.previousElementSibling; const icon = button.querySelector('.hint-icon'); if (content.classList.contains('show')) { content.classList.remove('show'); icon.classList.remove('rotated'); icon.textContent = '▼'; } else { content.classList.add('show'); icon.classList.add('rotated'); icon.textContent = '▲'; } }</script>",
        }],
        css=ANKI_CSS,
    )
    
    # Reversed model (creates two cards automatically)
    reversed_model = genanki.Model(
        hash_id("model:Markdown Reversed"),
        "Markdown Reversed",
        fields=[
            {"name": "Front"}, 
            {"name": "Back"}, 
            {"name": "Mnemonic"}, 
            {"name": "Example"}
        ],
        templates=[
            {
                "name": "Card 1",
                "qfmt": "{{Front}}",
                "afmt": "{{Front}}<hr id='answer'>{{Back}}{{#Mnemonic}}<div class=\"mnemo\">{{Mnemonic}}</div>{{/Mnemonic}}{{#Example}}<div class=\"example\">{{Example}}</div>{{/Example}}<script>function toggleHint(hintId) { const content = document.getElementById(hintId); const button = content.previousElementSibling; const icon = button.querySelector('.hint-icon'); if (content.classList.contains('show')) { content.classList.remove('show'); icon.classList.remove('rotated'); icon.textContent = '▼'; } else { content.classList.add('show'); icon.classList.add('rotated'); icon.textContent = '▲'; } }</script>",
            },
            {
                "name": "Card 2",
                "qfmt": "{{Back}}",
                "afmt": "{{Back}}<hr id='answer'>{{Front}}{{#Mnemonic}}<div class=\"mnemo\">{{Mnemonic}}</div>{{/Mnemonic}}{{#Example}}<div class=\"example\">{{Example}}</div>{{/Example}}<script>function toggleHint(hintId) { const content = document.getElementById(hintId); const button = content.previousElementSibling; const icon = button.querySelector('.hint-icon'); if (content.classList.contains('show')) { content.classList.remove('show'); icon.classList.remove('rotated'); icon.textContent = '▼'; } else { content.classList.add('show'); icon.classList.add('rotated'); icon.textContent = '▲'; } }</script>",
            }
        ],
        css=ANKI_CSS,
    )
    
    # Cloze model (fill-in-the-blank)
    cloze_model = genanki.Model(
        hash_id("model:Markdown Cloze"),
        "Markdown Cloze",
        fields=[
            {"name": "Text"}, 
            {"name": "Extra"}, 
            {"name": "Mnemonic"}, 
            {"name": "Example"}
        ],
        templates=[{
            "name": "Cloze",
            "qfmt": "{{cloze:Text}}",
            "afmt": "{{cloze:Text}}<hr id='answer'>{{Extra}}{{#Mnemonic}}<div class=\"mnemo\">{{Mnemonic}}</div>{{/Mnemonic}}{{#Example}}<div class=\"example\">{{Example}}</div>{{/Example}}<script>function toggleHint(hintId) { const content = document.getElementById(hintId); const button = content.previousElementSibling; const icon = button.querySelector('.hint-icon'); if (content.classList.contains('show')) { content.classList.remove('show'); icon.classList.remove('rotated'); icon.textContent = '▼'; } else { content.classList.add('show'); icon.classList.add('rotated'); icon.textContent = '▲'; } }</script>",
        }],
        css=ANKI_CSS,
        model_type=genanki.Model.CLOZE,
    )
    
    return deck_id, basic_model, reversed_model, cloze_model

def build_deck(deck_name: str, cards: List[Dict], out_path: str) -> None:
    deck_id, basic_model, reversed_model, cloze_model = build_models(deck_name)
    deck = genanki.Deck(deck_id, deck_name)

    # Create markdown processor with custom mnemonic handling
    md = markdown.Markdown(extensions=["extra", "sane_lists", "smarty"])
    
    # Add custom processing for mnemonics and hints
    def process_special_content(html):
        """Convert mnemonic patterns and hidden hints to styled elements"""
        import re
        
        # Pattern to match "Mnemo: content" or "Mnémo: content"
        mnemo_pattern = r'<p>(?:Mnemo|Mnémo):\s*(.+?)</p>'
        def replace_mnemo(match):
            content = match.group(1)
            return f'<div class="mnemo">{content}</div>'
        html = re.sub(mnemo_pattern, replace_mnemo, html, flags=re.IGNORECASE)
        
        # Pattern to match <hidden title="Hint">content</hidden>
        hint_pattern = r'<hidden\s+title="([^"]*)"[^>]*>(.*?)</hidden>'
        def replace_hint(match):
            title = match.group(1) or "Hint"
            content = match.group(2).strip()
            # Generate unique ID for each hint
            hint_id = f"hint_{hash(content) % 10000}"
            return f'''<div class="hint-container">
                <button class="hint-button" onclick="toggleHint('{hint_id}')">
                    <span>{title}</span>
                    <span class="hint-icon">▼</span>
                </button>
                <div class="hint-content" id="{hint_id}">{content}</div>
            </div>'''
        html = re.sub(hint_pattern, replace_hint, html, flags=re.DOTALL)
        
        return html

    for card in cards:
        ctype = card["type"]
        tags = card.get("tags", [])

        if ctype == "basic":
            front_html = process_special_content(md.reset().convert(card["front_md"]))
            back_html  = process_special_content(md.reset().convert(card["back_md"]))
            mnemonic_html = process_special_content(md.reset().convert(card["mnemonic_md"])) if card["mnemonic_md"] else ""
            example_html = process_special_content(md.reset().convert(card["example_md"])) if card["example_md"] else ""
            note = genanki.Note(model=basic_model, fields=[front_html, back_html, mnemonic_html, example_html], tags=tags)
            deck.add_note(note)

        elif ctype == "reversed":
            front_html = process_special_content(md.reset().convert(card["front_md"]))
            back_html  = process_special_content(md.reset().convert(card["back_md"]))
            mnemonic_html = process_special_content(md.reset().convert(card["mnemonic_md"])) if card["mnemonic_md"] else ""
            example_html = process_special_content(md.reset().convert(card["example_md"])) if card["example_md"] else ""
            # Use reversed model which automatically creates both directions
            note = genanki.Note(model=reversed_model, fields=[front_html, back_html, mnemonic_html, example_html], tags=tags)
            deck.add_note(note)

        elif ctype == "cloze":
            # For cloze, we still allow Markdown (which may contain the {{c1::...}} chunks)
            text_html  = process_special_content(md.reset().convert(card["front_md"]))
            extra_html = process_special_content(md.reset().convert(card["back_md"])) if card["back_md"] else ""
            mnemonic_html = process_special_content(md.reset().convert(card["mnemonic_md"])) if card["mnemonic_md"] else ""
            example_html = process_special_content(md.reset().convert(card["example_md"])) if card["example_md"] else ""
            note = genanki.Note(model=cloze_model, fields=[text_html, extra_html, mnemonic_html, example_html], tags=tags)
            deck.add_note(note)

        else:
            # Should not happen due to validation; skip if it does.
            continue

    genanki.Package(deck).write_to_file(out_path)
    print(f"✅ Wrote deck: {out_path}  ({len(cards)} total notes)")

def main():
    parser = argparse.ArgumentParser(description="Convert Markdown (with types) to Anki .apkg")
    parser.add_argument("markdown_file", help="Path to Markdown file")
    parser.add_argument("-o", "--output", default=None, help="Output .apkg path (default: <deck_name>.apkg)")
    parser.add_argument("--deck", default=None, help="Deck name (overrides top-level '# Heading')")
    args = parser.parse_args()

    if not os.path.exists(args.markdown_file):
        print(f"❌ File not found: {args.markdown_file}", file=sys.stderr)
        sys.exit(1)

    with open(args.markdown_file, "r", encoding="utf-8") as f:
        md_text = f.read()

    deck_from_heading, cards = parse_markdown(md_text)
    if not cards:
        print("❌ No valid cards found. Use 'Front:'/'Back:' and separate cards with '==='.")
        sys.exit(1)

    deck_name = args.deck or deck_from_heading or "Markdown Deck"
    output = args.output or f"{deck_name}.apkg"

    build_deck(deck_name, cards, output)

if __name__ == "__main__":
    main()
