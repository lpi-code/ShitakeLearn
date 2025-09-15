/**
 * Simplified LLM service for the web app
 * This will make HTTP calls to external LLM APIs directly
 */

interface ModelChoice {
  model: string;
  provider: 'openai' | 'anthropic' | 'ollama';
  tokensUsed?: number;
}

interface Flashcard {
  front: string;
  back: string;
  difficulty: 'easy' | 'medium' | 'hard';
  tags: string[];
}

export class LLMService {
  private apiKey: string;

  constructor() {
    this.apiKey = process.env.OPENAI_API_KEY || '';
  }

  async generateGlossary(
    text: string,
    langSrc: string,
    langTgt: string,
    model: ModelChoice
  ): Promise<Record<string, string>> {
    // Simplified glossary generation
    const prompt = `Extract key vocabulary from this ${langSrc} text and provide translations to ${langTgt}. Format as JSON object with ${langSrc} terms as keys and ${langTgt} translations as values.

Text: ${text.substring(0, 2000)}...

Return only the JSON object, no other text.`;

    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: 'You are a language learning assistant. Generate accurate vocabulary translations.' },
            { role: 'user', content: prompt }
          ],
          temperature: 0.1,
          max_tokens: 1000,
        }),
      });

      const data = await response.json();
      const glossaryText = data.choices[0]?.message?.content || '{}';
      
      try {
        return JSON.parse(glossaryText);
      } catch {
        return {};
      }
    } catch (error) {
      console.error('Failed to generate glossary:', error);
      return {};
    }
  }

  async generateFlashcards(
    text: string,
    glossary: Record<string, string>,
    langSrc: string,
    langTgt: string,
    subject: string | undefined,
    model: ModelChoice
  ): Promise<Flashcard[]> {
    const glossaryText = Object.entries(glossary)
      .slice(0, 20) // Limit to prevent prompt overflow
      .map(([key, value]) => `${key}: ${value}`)
      .join('\n');

    const prompt = `Create language learning flashcards from this ${langSrc} text. Generate cards that help learners practice ${langSrc} to ${langTgt}.

${subject ? `Subject: ${subject}\n` : ''}
Key vocabulary:
${glossaryText}

Text content:
${text.substring(0, 3000)}...

Create 15-25 flashcards in JSON format:
{
  "cards": [
    {
      "front": "${langSrc} term or phrase",
      "back": "${langTgt} translation with example",
      "difficulty": "easy|medium|hard",
      "tags": ["relevant", "tags"]
    }
  ]
}

Focus on practical vocabulary and phrases. Include context in the back side.`;

    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: 'You are an expert language learning flashcard creator. Generate high-quality, practical flashcards.' },
            { role: 'user', content: prompt }
          ],
          temperature: 0.2,
          max_tokens: 2000,
        }),
      });

      const data = await response.json();
      const cardsText = data.choices[0]?.message?.content || '{"cards": []}';
      
      try {
        const parsed = JSON.parse(cardsText);
        return parsed.cards || [];
      } catch {
        return [];
      }
    } catch (error) {
      console.error('Failed to generate flashcards:', error);
      return [];
    }
  }
}