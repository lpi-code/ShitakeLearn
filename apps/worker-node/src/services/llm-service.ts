import { Redis } from '@upstash/redis';
import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';
import fetch from 'node-fetch';
import { logger, logLLMCall } from '../lib/logger';

interface CompletionOptions {
  maxTokens?: number;
  temperature?: number;
  timeout?: number;
}

interface CompletionResult {
  content: string;
  tokensUsed?: number;
  model: string;
  latency: number;
}

export class LLMService {
  private openai?: OpenAI;
  private anthropic?: Anthropic;

  constructor(private redis: Redis) {
    // Initialize OpenAI if API key is provided
    if (process.env.OPENAI_API_KEY) {
      this.openai = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY,
        timeout: 60000, // 60 seconds
      });
    }

    // Initialize Anthropic if API key is provided
    if (process.env.ANTHROPIC_API_KEY) {
      this.anthropic = new Anthropic({
        apiKey: process.env.ANTHROPIC_API_KEY,
        timeout: 60000, // 60 seconds
      });
    }
  }

  async generateCompletion(
    systemPrompt: string,
    userPrompt: string,
    model: string = 'gpt-4o-mini',
    options: CompletionOptions = {}
  ): Promise<CompletionResult> {
    const startTime = Date.now();
    const maxTokens = options.maxTokens || 1500;
    const temperature = options.temperature || 0.3;

    try {
      let result: CompletionResult;

      if (model.startsWith('gpt-') && this.openai) {
        result = await this.callOpenAI(systemPrompt, userPrompt, model, maxTokens, temperature);
      } else if (model.startsWith('claude-') && this.anthropic) {
        result = await this.callAnthropic(systemPrompt, userPrompt, model, maxTokens, temperature);
      } else if (model.includes('ollama') || process.env.OLLAMA_ENDPOINT) {
        result = await this.callOllama(systemPrompt, userPrompt, model, maxTokens, temperature);
      } else {
        throw new Error(`Unsupported model: ${model}`);
      }

      const latency = Date.now() - startTime;
      result.latency = latency;

      logLLMCall(model, result.tokensUsed || 0, latency, true);

      return result;

    } catch (error) {
      const latency = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      logger.error('LLM API call failed', {
        model,
        error: errorMessage,
        latency,
        systemPrompt: systemPrompt.substring(0, 100),
        userPrompt: userPrompt.substring(0, 100),
      });

      logLLMCall(model, 0, latency, false);

      throw new Error(`LLM API call failed: ${errorMessage}`);
    }
  }

  private async callOpenAI(
    systemPrompt: string,
    userPrompt: string,
    model: string,
    maxTokens: number,
    temperature: number
  ): Promise<CompletionResult> {
    if (!this.openai) {
      throw new Error('OpenAI client not initialized');
    }

    const response = await this.openai.chat.completions.create({
      model: this.mapOpenAIModel(model),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      max_tokens: maxTokens,
      temperature,
      timeout: 60000,
    });

    const choice = response.choices[0];
    if (!choice?.message?.content) {
      throw new Error('No content returned from OpenAI API');
    }

    return {
      content: choice.message.content,
      tokensUsed: response.usage?.total_tokens,
      model: response.model,
      latency: 0, // Will be set by caller
    };
  }

  private async callAnthropic(
    systemPrompt: string,
    userPrompt: string,
    model: string,
    maxTokens: number,
    temperature: number
  ): Promise<CompletionResult> {
    if (!this.anthropic) {
      throw new Error('Anthropic client not initialized');
    }

    const response = await this.anthropic.messages.create({
      model: this.mapAnthropicModel(model),
      system: systemPrompt,
      messages: [
        { role: 'user', content: userPrompt },
      ],
      max_tokens: maxTokens,
      temperature,
    });

    const content = response.content
      .filter(block => block.type === 'text')
      .map(block => 'text' in block ? block.text : '')
      .join('');

    if (!content) {
      throw new Error('No content returned from Anthropic API');
    }

    return {
      content,
      tokensUsed: response.usage.input_tokens + response.usage.output_tokens,
      model: response.model,
      latency: 0, // Will be set by caller
    };
  }

  private async callOllama(
    systemPrompt: string,
    userPrompt: string,
    model: string,
    maxTokens: number,
    temperature: number
  ): Promise<CompletionResult> {
    const endpoint = process.env.OLLAMA_ENDPOINT || 'http://localhost:11434';
    const url = `${endpoint}/api/generate`;

    // Clean model name for Ollama (remove any provider prefixes)
    const cleanModel = model.replace(/^ollama[:\-]/, '');

    const requestBody = {
      model: cleanModel,
      prompt: `${systemPrompt}\n\nHuman: ${userPrompt}\n\nAssistant:`,
      options: {
        temperature,
        num_predict: maxTokens,
      },
      stream: false,
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
      timeout: 300000, // 5 minutes for local models
    } as any);

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Ollama API error: ${response.status} - ${errorText}`);
    }

    const data = await response.json() as any;

    if (!data.response) {
      throw new Error('No response returned from Ollama API');
    }

    return {
      content: data.response,
      tokensUsed: data.eval_count || 0,
      model: cleanModel,
      latency: 0, // Will be set by caller
    };
  }

  private mapOpenAIModel(model: string): string {
    // Map our internal model names to OpenAI model names
    const modelMap: Record<string, string> = {
      'gpt-4o': 'gpt-4-turbo-preview',
      'gpt-4o-mini': 'gpt-4-0125-preview',
      'gpt-4': 'gpt-4',
      'gpt-3.5-turbo': 'gpt-3.5-turbo-0125',
    };

    return modelMap[model] || model;
  }

  private mapAnthropicModel(model: string): string {
    // Map our internal model names to Anthropic model names
    const modelMap: Record<string, string> = {
      'claude-3-opus': 'claude-3-opus-20240229',
      'claude-3-sonnet': 'claude-3-sonnet-20240229',
      'claude-3-haiku': 'claude-3-haiku-20240307',
    };

    return modelMap[model] || model;
  }

  // Batch processing for multiple prompts
  async generateBatch(
    requests: Array<{
      systemPrompt: string;
      userPrompt: string;
      model: string;
      options?: CompletionOptions;
    }>
  ): Promise<CompletionResult[]> {
    // For now, process sequentially to avoid rate limits
    // In production, you might want to implement proper batching
    const results: CompletionResult[] = [];

    for (const request of requests) {
      try {
        const result = await this.generateCompletion(
          request.systemPrompt,
          request.userPrompt,
          request.model,
          request.options
        );
        results.push(result);
      } catch (error) {
        logger.error('Batch completion failed', {
          model: request.model,
          error: error instanceof Error ? error.message : String(error),
        });
        
        // Add failed result to maintain array order
        results.push({
          content: '',
          model: request.model,
          latency: 0,
          tokensUsed: 0,
        });
      }
    }

    return results;
  }

  // Health check for LLM services
  async healthCheck(): Promise<Record<string, boolean>> {
    const health: Record<string, boolean> = {};

    // Test OpenAI
    if (this.openai) {
      try {
        await this.openai.models.list();
        health.openai = true;
      } catch {
        health.openai = false;
      }
    }

    // Test Anthropic
    if (this.anthropic) {
      try {
        // Anthropic doesn't have a simple health check endpoint
        // We'll just check if the client is initialized
        health.anthropic = !!this.anthropic;
      } catch {
        health.anthropic = false;
      }
    }

    // Test Ollama
    if (process.env.OLLAMA_ENDPOINT) {
      try {
        const response = await fetch(`${process.env.OLLAMA_ENDPOINT}/api/tags`, {
          timeout: 5000,
        } as any);
        health.ollama = response.ok;
      } catch {
        health.ollama = false;
      }
    }

    return health;
  }
}
