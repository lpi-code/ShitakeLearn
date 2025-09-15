import { SupabaseClient } from '@supabase/supabase-js';
import { Redis } from '@upstash/redis';
import { 
  CardsJob, 
  CardsResult, 
  ModelConfig,
  chooseModel,
  chunkText,
  getCacheKey,
  generateStoragePath 
} from '@shitake-learn/shared';
import { logger, logJobStart, logJobComplete, logJobError, logLLMCall } from '../lib/logger';
import { LLMService } from '../services/llm-service';
import { DeduplicationService } from '../services/deduplication-service';

export class CardsWorker {
  private llmService: LLMService;
  private deduplicationService: DeduplicationService;

  constructor(
    private supabase: SupabaseClient,
    private redis: Redis
  ) {
    this.llmService = new LLMService(redis);
    this.deduplicationService = new DeduplicationService();
  }

  async process(jobData: CardsJob): Promise<CardsResult> {
    const startTime = Date.now();
    logJobStart('cards', jobData.upload_id, jobData);

    try {
      // Get model configuration
      const modelConfig = await this.getModelConfig();
      const selectedModel = chooseModel(modelConfig);
      
      logger.info('Model selected for cards generation', {
        uploadId: jobData.upload_id,
        model: selectedModel.model,
        isCanary: selectedModel.is_canary,
      });

      // Update status
      await this.supabase.rpc('update_upload_status', {
        p_upload_id: jobData.upload_id,
        p_status: 'llm_pass1',
        p_message: `Starting LLM processing with ${selectedModel.model}`,
      });

      // Download extracted text
      const { data: textData, error: downloadError } = await this.supabase.storage
        .from('uploads')
        .download(jobData.extracted_text_path);

      if (downloadError || !textData) {
        throw new Error(`Failed to download extracted text: ${downloadError?.message}`);
      }

      const extractedText = await textData.text();
      
      if (!extractedText.trim()) {
        throw new Error('Extracted text is empty');
      }

      logger.info('Text loaded for processing', {
        uploadId: jobData.upload_id,
        textLength: extractedText.length,
        wordCount: extractedText.split(/\s+/).length,
      });

      // Check cache for existing results
      const cacheKey = getCacheKey('cards', jobData.lang_src, jobData.lang_tgt, selectedModel.model);
      const contentHash = await this.computeContentHash(extractedText);
      const fullCacheKey = `${cacheKey}:${contentHash}`;
      
      const cached = await this.redis.get(fullCacheKey);
      if (cached) {
        logger.info('Using cached results', { uploadId: jobData.upload_id });
        return this.processCachedResult(jobData, cached as any, selectedModel.model);
      }

      // Step 1: Generate glossary
      const glossary = await this.generateGlossary(
        extractedText, 
        jobData.lang_src, 
        jobData.lang_tgt,
        jobData.subject,
        selectedModel.model
      );

      await this.supabase.rpc('update_upload_status', {
        p_upload_id: jobData.upload_id,
        p_status: 'llm_pass2',
        p_message: `Glossary generated (${glossary.terms.length} terms), creating flashcards`,
      });

      // Step 2: Chunk text and generate cards
      const chunks = chunkText(extractedText, 1200, 100);
      logger.info('Text chunked for processing', {
        uploadId: jobData.upload_id,
        totalChunks: chunks.length,
        averageChunkSize: Math.round(extractedText.length / chunks.length),
      });

      const allCards: any[] = [];
      let totalTokensUsed = 0;

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const chunkCards = await this.generateCardsForChunk(
          chunk,
          glossary,
          jobData.lang_src,
          jobData.lang_tgt,
          selectedModel.model,
          i,
          chunks.length
        );

        allCards.push(...chunkCards.cards);
        totalTokensUsed += chunkCards.tokensUsed;

        // Update progress
        const progress = Math.round(((i + 1) / chunks.length) * 100);
        if (i % 2 === 0 || i === chunks.length - 1) { // Update every 2 chunks or on last chunk
          await this.supabase.rpc('log_event', {
            p_upload_id: jobData.upload_id,
            p_phase: 'cards',
            p_message: `Processing chunk ${i + 1}/${chunks.length} (${progress}%)`,
            p_level: 'info',
            p_metadata: { 
              chunk: i + 1, 
              total_chunks: chunks.length, 
              progress: progress,
              cards_so_far: allCards.length 
            },
          });
        }
      }

      await this.supabase.rpc('update_upload_status', {
        p_upload_id: jobData.upload_id,
        p_status: 'dedup',
        p_message: `Generated ${allCards.length} cards, removing duplicates`,
      });

      // Step 3: Deduplicate cards
      const dedupeStartTime = Date.now();
      const deduplicatedCards = await this.deduplicationService.removeDuplicates(allCards);
      const dedupeDuration = Date.now() - dedupeStartTime;

      const dedupeStats = {
        original_count: allCards.length,
        duplicates_removed: allCards.length - deduplicatedCards.length,
        final_count: deduplicatedCards.length,
        deduplication_time_ms: dedupeDuration,
      };

      logger.info('Deduplication completed', {
        uploadId: jobData.upload_id,
        ...dedupeStats,
      });

      // Step 4: Format as markdown and upload
      const markdown = this.formatAsMarkdown(deduplicatedCards, jobData.lang_src, jobData.lang_tgt);
      const outputPath = generateStoragePath(jobData.upload_id, 'output', 'md');

      const { error: uploadError } = await this.supabase.storage
        .from('uploads')
        .upload(outputPath, markdown, {
          contentType: 'text/markdown',
          upsert: true,
        });

      if (uploadError) {
        throw new Error(`Failed to upload results: ${uploadError.message}`);
      }

      // Step 5: Save output record
      const { error: outputError } = await this.supabase
        .from('outputs')
        .insert({
          upload_id: jobData.upload_id,
          markdown_path: outputPath,
          card_count: deduplicatedCards.length,
          glossary_json: glossary,
          dedupe_stats: dedupeStats,
          model_used: selectedModel.model,
          tokens_used: totalTokensUsed,
          processing_time_ms: Date.now() - startTime,
        });

      if (outputError) {
        throw new Error(`Failed to save output record: ${outputError.message}`);
      }

      // Step 6: Update upload status to completed
      await this.supabase.rpc('update_upload_status', {
        p_upload_id: jobData.upload_id,
        p_status: 'done',
        p_message: `Processing completed successfully`,
        p_stats: {
          total_cards: deduplicatedCards.length,
          tokens_used: totalTokensUsed,
          processing_time_ms: Date.now() - startTime,
          model_used: selectedModel.model,
          is_canary: selectedModel.is_canary,
        },
      });

      // Cache the result
      const resultToCache = {
        cards: deduplicatedCards,
        glossary,
        stats: dedupeStats,
        model: selectedModel.model,
      };
      await this.redis.set(fullCacheKey, resultToCache, { ex: 86400 * 7 }); // 7 days

      // Record model metrics
      await this.supabase.rpc('record_model_metrics', {
        p_model_name: selectedModel.model,
        p_success: true,
        p_latency_ms: Date.now() - startTime,
        p_tokens_used: totalTokensUsed,
      });

      const result: CardsResult = {
        success: true,
        output_path: outputPath,
        card_count: deduplicatedCards.length,
        glossary_size: glossary.terms.length,
        model_used: selectedModel.model,
        tokens_used: totalTokensUsed,
        dedupe_stats: dedupeStats,
        metadata: {
          processing_time_ms: Date.now() - startTime,
          chunks_processed: chunks.length,
          is_canary: selectedModel.is_canary,
          cached: false,
        },
      };

      const duration = Date.now() - startTime;
      logJobComplete('cards', jobData.upload_id, result, duration);

      return result;

    } catch (error) {
      const duration = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      logJobError('cards', jobData.upload_id, error as Error, jobData);

      // Record failed model metrics
      const modelConfig = await this.getModelConfig();
      const selectedModel = chooseModel(modelConfig);
      await this.supabase.rpc('record_model_metrics', {
        p_model_name: selectedModel.model,
        p_success: false,
        p_latency_ms: duration,
      });

      // Update upload status to error
      await this.supabase.rpc('update_upload_status', {
        p_upload_id: jobData.upload_id,
        p_status: 'error',
        p_message: `Cards generation failed: ${errorMessage}`,
        p_error_message: errorMessage,
      });

      return {
        success: false,
        output_path: '',
        card_count: 0,
        glossary_size: 0,
        model_used: selectedModel.model,
        error: errorMessage,
        metadata: {
          processing_time_ms: duration,
        },
      };
    }
  }

  private async getModelConfig(): Promise<ModelConfig> {
    try {
      const { data, error } = await this.supabase
        .from('feature_flags')
        .select('value')
        .eq('key', 'llm_config')
        .eq('is_active', true)
        .single();

      if (error || !data) {
        // Default configuration
        return {
          llm_default: 'gpt-4o-mini',
          canary: { 'gpt-4o': 0.1 },
        };
      }

      return data.value as ModelConfig;
    } catch (error) {
      logger.warn('Failed to fetch model config, using defaults', { error: error instanceof Error ? error.message : String(error) });
      return {
        llm_default: 'gpt-4o-mini',
        canary: { 'gpt-4o': 0.1 },
      };
    }
  }

  private async generateGlossary(
    text: string,
    langSrc: string,
    langTgt: string,
    subject?: string,
    model: string = 'gpt-4o-mini'
  ): Promise<any> {
    // Take a sample of the text for glossary generation (first 2000 chars)
    const textSample = text.substring(0, 2000);
    
    const systemPrompt = `You convert lecture content into concise language-learning flash cards in Markdown. Follow formatting rules strictly. Prefer high-value terms. Avoid duplicates.`;
    
    const userPrompt = `Goal: Extract a concise bilingual glossary.

Source language: ${langSrc}
Target language: ${langTgt}
${subject ? `Subject area: ${subject}` : ''}

Text:
---
${textSample}
---

Rules:
- Output JSON: {"terms":[{"source":"...","target":"...","pos":"...","note":"..."}]}
- 100–200 entries max, no duplicates, natural translations in ${langTgt}.
- Focus on domain-specific terms, technical vocabulary, and high-value expressions.
- Include part of speech (pos) where helpful.
- Add contextual notes only when necessary for clarity.`;

    const result = await this.llmService.generateCompletion(
      systemPrompt,
      userPrompt,
      model,
      { maxTokens: 2000, temperature: 0.3 }
    );

    try {
      const glossary = JSON.parse(result.content);
      
      if (!glossary.terms || !Array.isArray(glossary.terms)) {
        throw new Error('Invalid glossary format');
      }

      return glossary;
    } catch (error) {
      logger.error('Failed to parse glossary JSON', { 
        content: result.content,
        error: error instanceof Error ? error.message : String(error)
      });
      
      // Fallback: create a minimal glossary
      return { terms: [] };
    }
  }

  private async generateCardsForChunk(
    chunk: string,
    glossary: any,
    langSrc: string,
    langTgt: string,
    model: string,
    chunkIndex: number,
    totalChunks: number
  ): Promise<{ cards: any[], tokensUsed: number }> {
    // Select relevant terms from glossary for this chunk
    const relevantTerms = glossary.terms.filter((term: any) => 
      chunk.toLowerCase().includes(term.source.toLowerCase()) ||
      chunk.toLowerCase().includes(term.target.toLowerCase())
    ).slice(0, 20); // Limit to 20 most relevant terms

    const glossarySlice = { terms: relevantTerms };

    const systemPrompt = `You convert lecture content into concise language-learning flash cards in Markdown. Follow formatting rules strictly. Prefer high-value terms. Avoid duplicates.`;
    
    const userPrompt = `Goal: Create Q/A flash cards in Markdown for ${langTgt}.

Context glossary (slice):
${JSON.stringify(glossarySlice, null, 2)}

Content chunk (${chunkIndex + 1}/${totalChunks}):
---
${chunk}
---

Rules:
- Output only Markdown.
- 10–30 cards per chunk.
- Format exactly:

### Q
<term or short prompt in ${langTgt}, max 12 words>

### A
<definition/translation/example sentence (1–2 lines).>

- Prefer high-value terms, fixed expressions, domain terminology.
- Include 1 short natural example per card.
- Avoid duplicates within and across chunks.`;

    const result = await this.llmService.generateCompletion(
      systemPrompt,
      userPrompt,
      model,
      { maxTokens: 1500, temperature: 0.4 }
    );

    // Parse the markdown to extract cards
    const cards = this.parseMarkdownCards(result.content);

    return {
      cards,
      tokensUsed: result.tokensUsed || 0,
    };
  }

  private parseMarkdownCards(markdown: string): any[] {
    const cards: any[] = [];
    const lines = markdown.split('\n');
    
    let currentCard: any = null;
    let currentSection: 'question' | 'answer' | null = null;
    let currentContent = '';

    for (const line of lines) {
      const trimmed = line.trim();
      
      if (trimmed.startsWith('### Q')) {
        // Save previous card if exists
        if (currentCard && currentCard.question && currentCard.answer) {
          cards.push(currentCard);
        }
        
        // Start new card
        currentCard = { question: '', answer: '' };
        currentSection = 'question';
        currentContent = '';
        
      } else if (trimmed.startsWith('### A')) {
        // Save question and switch to answer
        if (currentCard && currentSection === 'question') {
          currentCard.question = currentContent.trim();
        }
        currentSection = 'answer';
        currentContent = '';
        
      } else if (trimmed && currentSection) {
        // Accumulate content
        if (currentContent) currentContent += ' ';
        currentContent += trimmed;
      }
    }

    // Save last card
    if (currentCard && currentSection === 'answer') {
      currentCard.answer = currentContent.trim();
      if (currentCard.question && currentCard.answer) {
        cards.push(currentCard);
      }
    }

    return cards.filter(card => card.question && card.answer);
  }

  private formatAsMarkdown(cards: any[], langSrc: string, langTgt: string): string {
    const timestamp = new Date().toISOString().split('T')[0];
    const header = `# Flashcards (${langSrc} → ${langTgt})

Generated on ${timestamp}
Total cards: ${cards.length}

---

`;

    const cardMarkdown = cards.map(card => `### Q
${card.question}

### A
${card.answer}

`).join('');

    return header + cardMarkdown;
  }

  private async computeContentHash(content: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(content);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  private async processCachedResult(jobData: CardsJob, cached: any, model: string): Promise<CardsResult> {
    // Use cached result but still need to create output record
    const outputPath = generateStoragePath(jobData.upload_id, 'output', 'md');
    const markdown = this.formatAsMarkdown(cached.cards, jobData.lang_src, jobData.lang_tgt);

    // Upload markdown
    await this.supabase.storage
      .from('uploads')
      .upload(outputPath, markdown, {
        contentType: 'text/markdown',
        upsert: true,
      });

    // Create output record
    await this.supabase
      .from('outputs')
      .insert({
        upload_id: jobData.upload_id,
        markdown_path: outputPath,
        card_count: cached.cards.length,
        glossary_json: cached.glossary,
        dedupe_stats: { ...cached.stats, cached: true },
        model_used: model,
        tokens_used: 0, // Cached result
        processing_time_ms: 100, // Minimal time for cached result
      });

    // Update upload status
    await this.supabase.rpc('update_upload_status', {
      p_upload_id: jobData.upload_id,
      p_status: 'done',
      p_message: 'Processing completed using cached results',
      p_stats: {
        total_cards: cached.cards.length,
        cached: true,
        model_used: model,
      },
    });

    return {
      success: true,
      output_path: outputPath,
      card_count: cached.cards.length,
      glossary_size: cached.glossary.terms.length,
      model_used: model,
      tokens_used: 0,
      dedupe_stats: { ...cached.stats, cached: true },
      metadata: {
        processing_time_ms: 100,
        cached: true,
      },
    };
  }
}
