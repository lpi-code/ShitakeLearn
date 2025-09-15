import crypto from 'crypto';
import { ModelConfig, ModelChoice, LanguageCode } from './types';

// Content hashing for deduplication
export function computeContentHash(content: string | Buffer): string {
  const hash = crypto.createHash('sha256');
  hash.update(content);
  return hash.digest('hex');
}

// File extension to MIME type mapping
export function getMimeTypeFromExtension(filename: string): string | null {
  const ext = filename.toLowerCase().split('.').pop();
  const mimeMap: Record<string, string> = {
    'pdf': 'application/pdf',
    'ppt': 'application/vnd.ms-powerpoint',
    'pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'png': 'image/png',
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'gif': 'image/gif',
    'bmp': 'image/bmp',
    'tiff': 'image/tiff',
    'txt': 'text/plain',
    'md': 'text/markdown',
    'rtf': 'application/rtf'
  };
  return mimeMap[ext || ''] || null;
}

// Language code to full name mapping
export function getLanguageName(code: LanguageCode): string {
  const languageMap: Record<LanguageCode, string> = {
    'en': 'English',
    'es': 'Spanish',
    'fr': 'French',
    'de': 'German',
    'it': 'Italian',
    'pt': 'Portuguese',
    'zh': 'Chinese',
    'ja': 'Japanese',
    'ko': 'Korean',
    'ar': 'Arabic',
    'ru': 'Russian'
  };
  return languageMap[code];
}

// Model selection with canary routing
export function chooseModel(config: ModelConfig): ModelChoice {
  const random = Math.random();
  const canaryModels = config.canary || {};
  
  // Check if random falls into any canary bucket
  let cumulativePercent = 0;
  for (const [model, percent] of Object.entries(canaryModels)) {
    cumulativePercent += percent;
    if (random < cumulativePercent) {
      return {
        model,
        is_canary: true,
        timestamp: new Date().toISOString()
      };
    }
  }
  
  // Default model
  return {
    model: config.llm_default,
    is_canary: false,
    timestamp: new Date().toISOString()
  };
}

// Cache key generation
export function getCacheKey(prefix: string, ...parts: string[]): string {
  return `${prefix}:${parts.join(':')}`;
}

// Chunk text with overlap for LLM processing
export function chunkText(
  text: string, 
  maxTokens: number = 1200, 
  overlapTokens: number = 100
): string[] {
  // Rough token estimation: ~4 chars per token
  const maxChars = maxTokens * 4;
  const overlapChars = overlapTokens * 4;
  
  if (text.length <= maxChars) {
    return [text];
  }
  
  const chunks: string[] = [];
  let start = 0;
  
  while (start < text.length) {
    let end = Math.min(start + maxChars, text.length);
    
    // Try to end on sentence boundary
    if (end < text.length) {
      const sentenceEnd = text.lastIndexOf('.', end);
      if (sentenceEnd > start + maxChars * 0.5) {
        end = sentenceEnd + 1;
      }
    }
    
    const chunk = text.slice(start, end).trim();
    if (chunk.length > 0) {
      chunks.push(chunk);
    }
    
    // Move start forward, accounting for overlap
    start = end - overlapChars;
    
    // Avoid infinite loop
    if (start >= end - overlapChars) {
      start = end;
    }
  }
  
  return chunks;
}

// Rate limiting helpers
export function getRateLimitKey(userId: string, endpoint: string, windowType: 'hour' | 'day'): string {
  const now = new Date();
  const windowStart = windowType === 'hour' 
    ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours())
    : new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
  return `rate_limit:${userId}:${endpoint}:${windowStart.toISOString()}`;
}

// Error classification for canary rollback
export function classifyError(error: Error): 'retriable' | 'fatal' | 'rate_limit' {
  const message = error.message.toLowerCase();
  
  if (message.includes('rate limit') || message.includes('quota')) {
    return 'rate_limit';
  }
  
  if (
    message.includes('network') ||
    message.includes('timeout') ||
    message.includes('connection') ||
    message.includes('502') ||
    message.includes('503') ||
    message.includes('504')
  ) {
    return 'retriable';
  }
  
  return 'fatal';
}

// Validation helpers
export function validateFileSize(size: number, maxSize: number = 50 * 1024 * 1024): boolean {
  return size > 0 && size <= maxSize;
}

export function sanitizeFilename(filename: string): string {
  // Remove unsafe characters and limit length
  return filename
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .substring(0, 255);
}

// Storage path generation
export function generateStoragePath(userId: string, uploadId: string, type: 'source' | 'extracted' | 'output', extension: string): string {
  return `${userId}/${type}/${uploadId}.${extension}`;
}

// Job retry configuration
export function getRetryConfig(jobType: 'ingest' | 'extract' | 'cards') {
  const baseConfig = {
    attempts: 3,
    backoff: {
      type: 'exponential' as const,
      delay: 2000,
      multiplier: 2,
      maxDelay: 30000
    }
  };
  
  switch (jobType) {
    case 'extract':
      return {
        ...baseConfig,
        attempts: 5, // OCR can be flaky
        backoff: { ...baseConfig.backoff, delay: 5000 }
      };
    case 'cards':
      return {
        ...baseConfig,
        attempts: 4, // LLM calls need more retries
        backoff: { ...baseConfig.backoff, delay: 3000 }
      };
    default:
      return baseConfig;
  }
}

// Environment validation
export function validateEnvironment() {
  const required = [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'UPSTASH_REDIS_URL',
    'UPSTASH_REDIS_TOKEN'
  ];
  
  const missing = required.filter(key => !process.env[key]);
  
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}

// Text quality metrics
export function assessTextQuality(text: string): { confidence: number; wordCount: number; hasStructure: boolean } {
  const words = text.trim().split(/\s+/).filter(word => word.length > 0);
  const wordCount = words.length;
  
  // Check for structure indicators
  const hasStructure = /[.!?]/.test(text) && (
    text.includes('\n') || 
    text.includes('•') || 
    text.includes('-') ||
    /\d+\./.test(text)
  );
  
  // Confidence based on length and structure
  let confidence = Math.min(wordCount / 100, 1.0); // More words = higher confidence
  if (hasStructure) confidence *= 1.2;
  if (wordCount < 10) confidence *= 0.5;
  
  return {
    confidence: Math.min(confidence, 1.0),
    wordCount,
    hasStructure
  };
}
