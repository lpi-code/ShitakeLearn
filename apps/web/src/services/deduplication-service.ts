/**
 * Simplified deduplication service for the web app
 */

interface Flashcard {
  front: string;
  back: string;
  difficulty: 'easy' | 'medium' | 'hard';
  tags: string[];
}

export class DeduplicationService {
  private similarityThreshold = 0.85;

  async removeDuplicates(cards: Flashcard[]): Promise<Flashcard[]> {
    if (cards.length <= 1) {
      return cards;
    }

    const uniqueCards: Flashcard[] = [];

    for (const currentCard of cards) {
      let isDuplicate = false;

      // Check against all unique cards so far
      for (const existingCard of uniqueCards) {
        const similarity = this.calculateSimilarity(currentCard, existingCard);
        
        if (similarity > this.similarityThreshold) {
          isDuplicate = true;
          break;
        }
      }

      if (!isDuplicate) {
        uniqueCards.push(currentCard);
      }
    }

    return uniqueCards;
  }

  private calculateSimilarity(card1: Flashcard, card2: Flashcard): number {
    // Simple similarity calculation based on text overlap
    const front1 = this.normalizeText(card1.front);
    const front2 = this.normalizeText(card2.front);
    const back1 = this.normalizeText(card1.back);
    const back2 = this.normalizeText(card2.back);

    // Calculate similarity for both front and back
    const frontSimilarity = this.textSimilarity(front1, front2);
    const backSimilarity = this.textSimilarity(back1, back2);

    // Return the higher of the two similarities
    return Math.max(frontSimilarity, backSimilarity);
  }

  private normalizeText(text: string): string {
    return text.toLowerCase().trim().replace(/[^\w\s]/g, '');
  }

  private textSimilarity(text1: string, text2: string): number {
    if (text1 === text2) return 1.0;
    
    const words1 = text1.split(/\s+/);
    const words2 = text2.split(/\s+/);
    
    const set1 = new Set(words1);
    const set2 = new Set(words2);
    
    const intersection = new Set([...set1].filter(word => set2.has(word)));
    const union = new Set([...set1, ...set2]);
    
    return intersection.size / union.size;
  }
}