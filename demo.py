#!/usr/bin/env python3
"""
demo.py — Demo script showing the complete workflow
"""

import os
import sys
from pathlib import Path

# Add current directory to path for imports
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from chatgpt_processor import ChatGPTProcessor
from ShitakeLearn.md2anki import parse_markdown, build_deck


def demo_workflow():
    """Demonstrate the complete workflow"""
    
    print("🤖 Anki Card Generator Demo")
    print("=" * 50)
    
    # Check if we have an API key
    api_key = os.getenv('OPENAI_API_KEY')
    if not api_key:
        print("❌ Please set OPENAI_API_KEY environment variable")
        print("   export OPENAI_API_KEY='your-api-key-here'")
        return
    
    # Create sample content for demo
    sample_content = """
    French Language Lesson: Daily Routine Vocabulary
    
    Today we'll learn about daily routine vocabulary in French:
    
    1. Se lever (to get up) - pronounced "suh luh-vay"
    2. Prendre le petit-déjeuner (to have breakfast) - "prahn-druh luh puh-tee day-zhuh-nay"
    3. Aller au travail (to go to work) - "ah-lay oh trah-vahy"
    4. Déjeuner (to have lunch) - "day-zhuh-nay"
    5. Faire du sport (to do sports) - "fair duh sport"
    6. Dîner (to have dinner) - "dee-nay"
    7. Dormir (to sleep) - "dor-meer"
    
    Example sentences:
    - Je me lève à 7h du matin (I get up at 7am)
    - Je prends le petit-déjeuner à 8h (I have breakfast at 8am)
    - Je vais au travail en bus (I go to work by bus)
    """
    
    print("📝 Sample content created")
    print(f"Content length: {len(sample_content)} characters")
    
    try:
        # Initialize processor
        processor = ChatGPTProcessor(api_key, "gpt-4o")
        print("✅ ChatGPT processor initialized")
        
        # Generate cards
        print("🤖 Generating Anki cards...")
        result = processor.generate_anki_cards(
            sample_content,
            "Text file: demo_content.txt",
            "French",
            "beginner",
            "Daily Routine"
        )
        
        if result["success"]:
            print("✅ Cards generated successfully!")
            print(f"🔢 Tokens used: {result.get('tokens_used', 'N/A')}")
            
            # Save generated content
            output_file = "demo_generated_cards.md"
            processor.save_generated_content(result["content"], output_file)
            print(f"💾 Saved to: {output_file}")
            
            # Parse and validate
            deck_name, cards = parse_markdown(result["content"])
            print(f"📊 Parsed {len(cards)} cards from generated content")
            print(f"🏷️ Deck name: {deck_name or 'Generated Deck'}")
            
            # Show card preview
            print("\n📋 Card Preview:")
            for i, card in enumerate(cards[:3], 1):  # Show first 3 cards
                print(f"\nCard {i}:")
                print(f"  Type: {card['type']}")
                print(f"  Front: {card['front_md'][:100]}...")
                print(f"  Tags: {', '.join(card['tags'])}")
            
            if len(cards) > 3:
                print(f"\n... and {len(cards) - 3} more cards")
            
            # Generate Anki deck
            deck_file = "demo_deck.apkg"
            build_deck(deck_name or "Demo Deck", cards, deck_file)
            print(f"🎴 Anki deck generated: {deck_file}")
            
            print("\n✅ Demo completed successfully!")
            print(f"📁 Generated files:")
            print(f"   - {output_file} (markdown)")
            print(f"   - {deck_file} (Anki deck)")
            
        else:
            print(f"❌ Generation failed: {result['error']}")
            
    except Exception as e:
        print(f"❌ Demo failed: {e}")
        import traceback
        traceback.print_exc()


def show_usage():
    """Show usage information"""
    print("""
🤖 Anki Card Generator Demo

This demo shows the complete workflow:
1. Creates sample French vocabulary content
2. Generates Anki cards using ChatGPT
3. Parses and validates the cards
4. Creates an Anki deck file

Requirements:
- Set OPENAI_API_KEY environment variable
- Install required dependencies (pip install -r requirements.txt)

Usage:
  python demo.py

The demo will create:
- demo_generated_cards.md (markdown file)
- demo_deck.apkg (Anki deck file)
""")


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] in ["-h", "--help", "help"]:
        show_usage()
    else:
        demo_workflow()

