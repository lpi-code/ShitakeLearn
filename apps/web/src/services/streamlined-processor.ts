/**
 * Streamlined processing service that chains all steps seamlessly:
 * 1. Immediate processing without file storage
 * 2. Redis caching by file hash
 * 3. Direct chaining of extraction → cards generation
 * 4. Only history stored in database
 */

import { createServerClient } from '@supabase/ssr';
import { Redis } from '@upstash/redis';
import { computeContentHash, LanguageCode } from '@shitake-learn/shared';
import { LLMService } from './llm-service';
import { DeduplicationService } from './deduplication-service';
import crypto from 'crypto';

interface ModelConfig {
  models: Array<{
    model: string;
    is_canary: boolean;
    weight: number;
    provider: string;
    max_tokens: number;
    temperature: number;
  }>;
  fallback_model: string;
  canary_percentage: number;
}

interface ModelChoice {
  model: string;
  provider: 'openai' | 'anthropic' | 'ollama';
  tokensUsed?: number;
}

function chooseModel(config: ModelConfig): ModelChoice {
  // Simple model selection - choose first available model
  const model = config.models[0];
  return {
    model: model.model,
    provider: model.provider as 'openai' | 'anthropic' | 'ollama',
  };
}

export interface ProcessingRequest {
  file: File | Buffer;
  fileName: string;
  contentType: string;
  langSrc: LanguageCode;
  langTgt: LanguageCode;
  subject?: string;
  userId: string;
  onProgress?: (progress: number, message: string) => void;
}

export interface ProcessingResult {
  success: boolean;
  cardsMarkdown?: string;
  cardCount?: number;
  glossarySize?: number;
  modelUsed?: string;
  tokensUsed?: number;
  processingTimeMs?: number;
  fromCache?: boolean;
  error?: string;
  metadata?: {
    extractionMethod?: string;
    extractionTimeMs?: number;
    llmTimeMs?: number;
    deduplicationStats?: {
      originalCount: number;
      duplicatesRemoved: number;
      finalCount: number;
    };
  };
}

export class StreamlinedProcessor {
  private redis: Redis;
  private supabase: ReturnType<typeof createServerClient>;
  private llmService: LLMService;
  private deduplicationService: DeduplicationService;

  constructor() {
    // Initialize Redis
    this.redis = new Redis({
      url: process.env.UPSTASH_REDIS_URL!,
      token: process.env.UPSTASH_REDIS_TOKEN!,
    });

    // Initialize Supabase (service role for server-side operations)
    this.supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        cookies: {
          get: () => undefined,
          set: () => {},
          remove: () => {},
        },
      }
    );

    this.llmService = new LLMService();
    this.deduplicationService = new DeduplicationService();
  }

  async process(request: ProcessingRequest): Promise<ProcessingResult> {
    const startTime = Date.now();
    const sessionId = crypto.randomUUID();
    const progress = request.onProgress || (() => {});
    
    try {
      progress(5, 'Starting processing...');
      
      // Convert File to Buffer if needed
      const fileBuffer = request.file instanceof Buffer 
        ? request.file 
        : Buffer.from(await request.file.arrayBuffer());
      
      progress(10, 'Computing file hash...');
      // Compute content hash for caching and deduplication
      const contentHash = computeContentHash(fileBuffer);
      
      // Log processing start in history
      await this.logProcessingHistory(request.userId, sessionId, 'started', {
        fileName: request.fileName,
        contentType: request.contentType,
        contentHash,
        langSrc: request.langSrc,
        langTgt: request.langTgt,
        subject: request.subject,
      });

      progress(15, 'Checking cache...');
      // Check cache for complete processing result
      const cacheKey = this.createCacheKey(contentHash, request.langSrc, request.langTgt, request.subject);
      const cached = await this.redis.get(cacheKey);
      
      if (cached) {
        progress(100, 'Retrieved from cache!');
        await this.logProcessingHistory(request.userId, sessionId, 'completed_from_cache', {
          processingTimeMs: Date.now() - startTime,
          fromCache: true,
        });
        
        return {
          success: true,
          fromCache: true,
          processingTimeMs: Date.now() - startTime,
          ...(cached as any),
        };
      }

      progress(20, 'Extracting text from file...');
      // Step 1: Extract text (with caching)
      const { extractedText, extractionTimeMs } = await this.extractText(
        fileBuffer,
        request.contentType,
        request.fileName,
        request.langSrc,
        contentHash,
        (extractionProgress) => progress(20 + extractionProgress * 0.3, 'Processing file content...')
      );

      progress(50, 'Text extracted successfully');
      await this.logProcessingHistory(request.userId, sessionId, 'extraction_completed', {
        extractionTimeMs,
        textLength: extractedText.length,
        wordCount: extractedText.split(/\s+/).length,
      });

      progress(55, 'Configuring AI model...');
      // Step 2: Generate flashcards
      const cardsStartTime = Date.now();
      const modelConfig = await this.getModelConfig();
      const selectedModel = chooseModel(modelConfig);
      
      progress(60, 'Generating vocabulary glossary...');
      // Generate glossary first
      const glossary = await this.llmService.generateGlossary(
        extractedText,
        request.langSrc,
        request.langTgt,
        selectedModel
      );

      progress(75, 'Creating flashcards...');
      // Generate flashcards
      const rawCards = await this.llmService.generateFlashcards(
        extractedText,
        glossary,
        request.langSrc,
        request.langTgt,
        request.subject,
        selectedModel
      );

      progress(90, 'Removing duplicate cards...');
      // Deduplicate cards
      const uniqueCards = await this.deduplicationService.removeDuplicates(rawCards);
      const deduplicationStats = {
        originalCount: rawCards.length,
        duplicatesRemoved: rawCards.length - uniqueCards.length,
        finalCount: uniqueCards.length,
      };

      progress(95, 'Formatting cards...');
      // Format as markdown
      const cardsMarkdown = this.formatCardsAsMarkdown(uniqueCards, request.langSrc, request.langTgt);
      const llmTimeMs = Date.now() - cardsStartTime;

      const result: ProcessingResult = {
        success: true,
        cardsMarkdown,
        cardCount: uniqueCards.length,
        glossarySize: Object.keys(glossary).length,
        modelUsed: selectedModel.model,
        tokensUsed: selectedModel.tokensUsed, // This would come from LLM service
        processingTimeMs: Date.now() - startTime,
        fromCache: false,
        metadata: {
          extractionTimeMs,
          llmTimeMs,
          deduplicationStats,
        },
      };

      progress(98, 'Caching results...');
      // Cache the result (exclude processing time and metadata for caching)
      const cacheableResult = {
        cardsMarkdown,
        cardCount: result.cardCount,
        glossarySize: result.glossarySize,
        modelUsed: result.modelUsed,
        tokensUsed: result.tokensUsed,
      };
      
      // Cache for 7 days
      await this.redis.setex(cacheKey, 7 * 24 * 60 * 60, JSON.stringify(cacheableResult));

      await this.logProcessingHistory(request.userId, sessionId, 'completed', result);
      
      progress(100, `Generated ${result.cardCount} flashcards!`);
      return result;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const processingTimeMs = Date.now() - startTime;

      progress(100, `Error: ${errorMessage}`);
      await this.logProcessingHistory(request.userId, sessionId, 'failed', {
        error: errorMessage,
        processingTimeMs,
      });

      return {
        success: false,
        error: errorMessage,
        processingTimeMs,
      };
    }
  }

  private async extractText(
    fileBuffer: Buffer,
    contentType: string,
    fileName: string,
    langSrc: LanguageCode,
    contentHash: string,
    onProgress?: (progress: number) => void
  ): Promise<{ extractedText: string; extractionTimeMs: number }> {
    const startTime = Date.now();

    // Check extraction cache first
    const extractionCacheKey = `extraction:${contentHash}`;
    const cached = await this.redis.get(extractionCacheKey);
    
    if (cached) {
      return {
        extractedText: cached as string,
        extractionTimeMs: Date.now() - startTime,
      };
    }

    // Perform extraction based on content type
    let extractedText: string;
    
    if (contentType === 'text/plain' || contentType === 'text/markdown') {
      // Direct text extraction
      onProgress?.(50);
      extractedText = fileBuffer.toString('utf-8');
      onProgress?.(100);
    } else if (contentType === 'application/pdf') {
      // PDF extraction (simplified - would integrate with existing PDF extractor)
      onProgress?.(30);
      extractedText = await this.extractFromPDF(fileBuffer);
      onProgress?.(100);
    } else if (contentType.startsWith('image/')) {
      // OCR extraction with progress tracking
      extractedText = await this.extractFromImage(fileBuffer, langSrc, onProgress);
    } else {
      throw new Error(`Unsupported file type: ${contentType}`);
    }

    if (!extractedText.trim()) {
      throw new Error('No text could be extracted from the file');
    }

    // Cache extraction result for 7 days
    await this.redis.setex(extractionCacheKey, 7 * 24 * 60 * 60, extractedText);

    return {
      extractedText,
      extractionTimeMs: Date.now() - startTime,
    };
  }

  private async extractFromPDF(fileBuffer: Buffer): Promise<string> {
    // Basic PDF text extraction using pdf-parse
    try {
      const pdf = await import('pdf-parse');
      const data = await pdf.default(fileBuffer);
      return data.text;
    } catch (error) {
      console.error('PDF extraction failed:', error);
      throw new Error('PDF extraction not available - install pdf-parse package');
    }
  }

  private async extractFromImage(
    fileBuffer: Buffer, 
    langSrc: LanguageCode, 
    onProgress?: (progress: number) => void
  ): Promise<string> {
    try {
      const Tesseract = await import('tesseract.js');
      
      // Map language codes to Tesseract language codes
      const tesseractLangMap: Record<string, string> = {
        'en': 'eng',
        'es': 'spa',
        'fr': 'fra', 
        'de': 'deu',
        'it': 'ita',
        'pt': 'por',
        'zh': 'chi_sim',
        'ja': 'jpn',
        'ko': 'kor',
        'ar': 'ara',
        'ru': 'rus',
      };

      const ocrLang = tesseractLangMap[langSrc] || 'eng';
      
      console.log(`Starting OCR with language: ${ocrLang}`);
      onProgress?.(10);
      
      // Create worker and perform OCR
      const worker = await Tesseract.createWorker(ocrLang, {
        logger: (m) => {
          // Update progress based on Tesseract progress
          if (m.status === 'recognizing text' && m.progress) {
            onProgress?.(10 + m.progress * 80); // Progress from 10% to 90%
          }
        }
      });
      
      onProgress?.(20);
      
      try {
        const { data: { text } } = await worker.recognize(fileBuffer);
        
        if (!text.trim()) {
          throw new Error('No text could be extracted from the image');
        }
        
        onProgress?.(100);
        console.log(`OCR completed, extracted ${text.length} characters`);
        return text.trim();
        
      } finally {
        await worker.terminate();
      }
      
    } catch (error) {
      console.error('OCR extraction failed:', error);
      throw new Error(`Image OCR failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private createCacheKey(contentHash: string, langSrc: LanguageCode, langTgt: LanguageCode, subject?: string): string {
    const parts = [contentHash, langSrc, langTgt];
    if (subject) parts.push(subject);
    return `complete:${parts.join(':')}`;
  }

  private formatCardsAsMarkdown(cards: any[], langSrc: string, langTgt: string): string {
    const header = `# Flashcards (${langSrc.toUpperCase()} → ${langTgt.toUpperCase()})

Generated on: ${new Date().toISOString()}
Total cards: ${cards.length}

---

`;

    const cardMarkdown = cards.map((card, index) => {
      return `## Card ${index + 1}

**Front:** ${card.front}

**Back:** ${card.back}

---

`;
    }).join('');

    return header + cardMarkdown;
  }

  private async getModelConfig(): Promise<ModelConfig> {
    // Simplified model config - would integrate with existing getModelConfig
    return {
      models: [
        {
          model: 'gpt-4o-mini',
          is_canary: false,
          weight: 1.0,
          provider: 'openai',
          max_tokens: 4000,
          temperature: 0.1,
        }
      ],
      fallback_model: 'gpt-4o-mini',
      canary_percentage: 10,
    };
  }

  private async logProcessingHistory(
    userId: string,
    sessionId: string,
    status: 'started' | 'extraction_completed' | 'completed_from_cache' | 'completed' | 'failed',
    metadata: any
  ): Promise<void> {
    try {
      await this.supabase
        .from('processing_history')
        .insert({
          user_id: userId,
          session_id: sessionId,
          status,
          metadata,
          created_at: new Date().toISOString(),
        });
    } catch (error) {
      console.warn('Failed to log processing history:', error);
      // Don't fail the main processing flow
    }
  }
}