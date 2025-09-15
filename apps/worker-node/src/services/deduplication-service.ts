import { logger } from '../lib/logger';

interface Flashcard {
  question: string;
  answer: string;
  source_text?: string;
}

interface SimilarityMatch {
  index: number;
  similarity: number;
  reason: string;
}

export class DeduplicationService {
  private similarityThreshold = 0.85; // Threshold for considering cards similar

  async removeDuplicates(cards: Flashcard[]): Promise<Flashcard[]> {
    const startTime = Date.now();
    
    if (cards.length <= 1) {
      return cards;
    }

    logger.info('Starting deduplication process', {
      totalCards: cards.length,
      threshold: this.similarityThreshold,
    });

    const uniqueCards: Flashcard[] = [];
    const duplicateGroups: Array<{ representative: number; duplicates: number[] }> = [];

    for (let i = 0; i < cards.length; i++) {
      const currentCard = cards[i];
      let isDuplicate = false;
      let bestMatch: SimilarityMatch | null = null;

      // Check against all unique cards so far
      for (let j = 0; j < uniqueCards.length; j++) {
        const existingCard = uniqueCards[j];
        const similarity = this.calculateSimilarity(currentCard, existingCard);

        if (similarity > this.similarityThreshold) {
          isDuplicate = true;
          bestMatch = {
            index: j,
            similarity,
            reason: this.getSimilarityReason(currentCard, existingCard, similarity),
          };
          break;
        }
      }

      if (!isDuplicate) {
        // This is a unique card
        uniqueCards.push(currentCard);
      } else if (bestMatch) {
        // This is a duplicate, decide which one to keep
        const existingCard = uniqueCards[bestMatch.index];
        const betterCard = this.chooseBetterCard(currentCard, existingCard);
        
        if (betterCard === currentCard) {
          // Replace the existing card with the current one
          uniqueCards[bestMatch.index] = currentCard;
        }

        // Track the duplicate for logging
        const existingGroup = duplicateGroups.find(g => g.representative === bestMatch!.index);
        if (existingGroup) {
          existingGroup.duplicates.push(i);
        } else {
          duplicateGroups.push({
            representative: bestMatch.index,
            duplicates: [i],
          });
        }

        logger.debug('Duplicate card detected', {
          cardIndex: i,
          matchIndex: bestMatch.index,
          similarity: bestMatch.similarity,
          reason: bestMatch.reason,
          question: currentCard.question.substring(0, 50),
          matchQuestion: existingCard.question.substring(0, 50),
        });
      }
    }

    const duration = Date.now() - startTime;
    const duplicatesRemoved = cards.length - uniqueCards.length;

    logger.info('Deduplication completed', {
      originalCount: cards.length,
      uniqueCount: uniqueCards.length,
      duplicatesRemoved,
      duplicateGroups: duplicateGroups.length,
      duration,
      efficiencyGain: Math.round((duplicatesRemoved / cards.length) * 100),
    });

    return uniqueCards;
  }

  private calculateSimilarity(card1: Flashcard, card2: Flashcard): number {
    // Multi-factor similarity calculation
    const questionSim = this.stringSimilarity(
      this.normalizeText(card1.question),
      this.normalizeText(card2.question)
    );

    const answerSim = this.stringSimilarity(
      this.normalizeText(card1.answer),
      this.normalizeText(card2.answer)
    );

    // Weighted combination: question similarity is more important
    const weightedSimilarity = (questionSim * 0.7) + (answerSim * 0.3);

    // Boost similarity if both question and answer are highly similar
    if (questionSim > 0.8 && answerSim > 0.8) {
      return Math.min(weightedSimilarity * 1.1, 1.0);
    }

    return weightedSimilarity;
  }

  private stringSimilarity(str1: string, str2: string): number {
    if (str1 === str2) return 1.0;
    if (str1.length === 0 || str2.length === 0) return 0.0;

    // Use Jaccard similarity with word-level tokens
    const tokens1 = new Set(str1.toLowerCase().split(/\s+/));
    const tokens2 = new Set(str2.toLowerCase().split(/\s+/));

    const intersection = new Set([...tokens1].filter(x => tokens2.has(x)));
    const union = new Set([...tokens1, ...tokens2]);

    const jaccardSim = intersection.size / union.size;

    // Also calculate character-level similarity for short strings
    const levenshteinSim = this.levenshteinSimilarity(str1, str2);

    // Use the higher of the two similarities
    return Math.max(jaccardSim, levenshteinSim);
  }

  private levenshteinSimilarity(str1: string, str2: string): number {
    const maxLength = Math.max(str1.length, str2.length);
    if (maxLength === 0) return 1.0;

    const distance = this.levenshteinDistance(str1, str2);
    return 1 - (distance / maxLength);
  }

  private levenshteinDistance(str1: string, str2: string): number {
    const matrix: number[][] = [];

    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }

    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1, // substitution
            matrix[i][j - 1] + 1,     // insertion
            matrix[i - 1][j] + 1      // deletion
          );
        }
      }
    }

    return matrix[str2.length][str1.length];
  }

  private normalizeText(text: string): string {
    return text
      .toLowerCase()
      .trim()
      // Remove extra whitespace
      .replace(/\s+/g, ' ')
      // Remove common punctuation that doesn't affect meaning
      .replace(/[.,!?;:]/g, '')
      // Normalize quotes
      .replace(/[""'']/g, '"')
      // Remove markdown formatting
      .replace(/[*_`]/g, '');
  }

  private getSimilarityReason(card1: Flashcard, card2: Flashcard, similarity: number): string {
    const questionSim = this.stringSimilarity(
      this.normalizeText(card1.question),
      this.normalizeText(card2.question)
    );
    
    const answerSim = this.stringSimilarity(
      this.normalizeText(card1.answer),
      this.normalizeText(card2.answer)
    );

    if (questionSim > 0.9 && answerSim > 0.9) {
      return 'Nearly identical question and answer';
    } else if (questionSim > 0.9) {
      return 'Nearly identical question';
    } else if (answerSim > 0.9) {
      return 'Nearly identical answer';
    } else if (questionSim > 0.8) {
      return 'Very similar question';
    } else if (answerSim > 0.8) {
      return 'Very similar answer';
    } else {
      return `Overall similarity: ${Math.round(similarity * 100)}%`;
    }
  }

  private chooseBetterCard(card1: Flashcard, card2: Flashcard): Flashcard {
    // Scoring system to choose the better card
    let score1 = 0;
    let score2 = 0;

    // Prefer cards with more detailed answers
    if (card1.answer.length > card2.answer.length) {
      score1 += 2;
    } else if (card2.answer.length > card1.answer.length) {
      score2 += 2;
    }

    // Prefer cards with clearer questions (moderate length)
    const q1Len = card1.question.length;
    const q2Len = card2.question.length;
    const idealLength = 50; // Ideal question length

    const q1Distance = Math.abs(q1Len - idealLength);
    const q2Distance = Math.abs(q2Len - idealLength);

    if (q1Distance < q2Distance) {
      score1 += 1;
    } else if (q2Distance < q1Distance) {
      score2 += 1;
    }

    // Prefer cards with examples in the answer
    if (this.hasExample(card1.answer) && !this.hasExample(card2.answer)) {
      score1 += 2;
    } else if (this.hasExample(card2.answer) && !this.hasExample(card1.answer)) {
      score2 += 2;
    }

    // Prefer cards with proper formatting
    if (this.hasProperFormatting(card1) && !this.hasProperFormatting(card2)) {
      score1 += 1;
    } else if (this.hasProperFormatting(card2) && !this.hasProperFormatting(card1)) {
      score2 += 1;
    }

    // Return the card with higher score, or the first one if tied
    return score1 >= score2 ? card1 : card2;
  }

  private hasExample(answer: string): boolean {
    // Check for common example indicators
    const exampleIndicators = [
      'example:', 'e.g.', 'for instance', 'such as', '"', ':', 'like'
    ];
    
    const lowerAnswer = answer.toLowerCase();
    return exampleIndicators.some(indicator => lowerAnswer.includes(indicator));
  }

  private hasProperFormatting(card: Flashcard): boolean {
    // Basic formatting checks
    const hasProperPunctuation = /[.!?]$/.test(card.answer.trim());
    const hasReasonableLength = card.question.length > 5 && card.answer.length > 10;
    const notTooLong = card.question.length < 200 && card.answer.length < 500;

    return hasProperPunctuation && hasReasonableLength && notTooLong;
  }

  // Advanced deduplication with semantic clustering (for future implementation)
  async removeSemanticDuplicates(cards: Flashcard[]): Promise<Flashcard[]> {
    // This would use embeddings to find semantically similar cards
    // For now, fall back to string-based deduplication
    return this.removeDuplicates(cards);
  }
}
