import { IngestJob, ExtractJob, CardsJob } from './types';
import { getRetryConfig } from './utils';

// Queue names
export const QUEUE_NAMES = {
  INGEST: 'jobs:ingest',
  EXTRACT: 'jobs:extract', 
  CARDS: 'jobs:cards',
  DEAD: 'jobs:dead'
} as const;

// Job priorities
export const JOB_PRIORITY = {
  HIGH: 10,
  NORMAL: 5,
  LOW: 1
} as const;

// Job options by type
export const JOB_OPTIONS = {
  ingest: {
    priority: JOB_PRIORITY.HIGH,
    delay: 0,
    ...getRetryConfig('ingest'),
    removeOnComplete: 100,
    removeOnFail: 50
  },
  extract: {
    priority: JOB_PRIORITY.NORMAL,
    delay: 0,
    ...getRetryConfig('extract'),
    removeOnComplete: 50,
    removeOnFail: 25
  },
  cards: {
    priority: JOB_PRIORITY.NORMAL,
    delay: 0,
    ...getRetryConfig('cards'),
    removeOnComplete: 50,
    removeOnFail: 25
  }
} as const;

// Job data interfaces for type safety
export interface QueueJobData {
  [QUEUE_NAMES.INGEST]: IngestJob;
  [QUEUE_NAMES.EXTRACT]: ExtractJob;
  [QUEUE_NAMES.CARDS]: CardsJob;
}

// Job result interfaces
export interface IngestResult {
  success: boolean;
  next_queue: string;
  error?: string;
  metadata?: Record<string, unknown>;
}

export interface ExtractResult {
  success: boolean;
  extracted_text_path: string;
  text_length: number;
  confidence: number;
  ocr_method: 'native' | 'tesseract' | 'paddle' | 'cloud';
  error?: string;
  metadata?: Record<string, unknown>;
}

export interface CardsResult {
  success: boolean;
  output_path: string;
  card_count: number;
  glossary_size: number;
  model_used: string;
  tokens_used?: number;
  dedupe_stats?: {
    original_count: number;
    duplicates_removed: number;
    final_count: number;
  };
  error?: string;
  metadata?: Record<string, unknown>;
}

// Queue configuration
export const QUEUE_CONFIG = {
  defaultJobOptions: {
    removeOnComplete: 100,
    removeOnFail: 50
  },
  
  // Connection settings
  connection: {
    maxRetriesPerRequest: 3,
    retryDelayOnFailover: 100,
    maxRetriesPerRequest: null,
    lazyConnect: true,
    keepAlive: 30000
  },
  
  // Concurrency settings per worker type
  concurrency: {
    node_worker: 5, // LLM calls can be parallel but limited
    python_worker: 2 // OCR is CPU intensive
  },
  
  // Rate limiting
  limiter: {
    max: 10, // jobs per interval
    duration: 1000 // 1 second
  }
} as const;

// Dead letter queue handling
export const DLQ_CONFIG = {
  maxAttempts: 3,
  retryDelay: 60000, // 1 minute
  maxRetries: 5 // total retries from DLQ before permanent failure
} as const;

// Job status tracking
export type JobStatus = 'waiting' | 'active' | 'completed' | 'failed' | 'delayed' | 'stalled';

export interface JobProgress {
  upload_id: string;
  phase: string;
  progress: number; // 0-100
  message: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

// Monitoring and metrics
export interface QueueMetrics {
  queue_name: string;
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
  stalled: number;
  total_processed: number;
  avg_processing_time_ms: number;
  error_rate: number;
  timestamp: string;
}

// Health check interface
export interface QueueHealth {
  redis_connected: boolean;
  queues_responsive: boolean;
  workers_active: number;
  last_job_processed: string | null;
  error_count_last_hour: number;
}

// Helper functions for queue operations
export function createJobId(uploadId: string, phase: string): string {
  return `${uploadId}:${phase}:${Date.now()}`;
}

export function parseJobId(jobId: string): { uploadId: string; phase: string; timestamp: number } | null {
  const parts = jobId.split(':');
  if (parts.length !== 3) return null;
  
  return {
    uploadId: parts[0],
    phase: parts[1], 
    timestamp: parseInt(parts[2], 10)
  };
}

export function getJobTimeout(jobType: keyof typeof JOB_OPTIONS): number {
  const timeouts = {
    ingest: 30000, // 30 seconds
    extract: 300000, // 5 minutes 
    cards: 600000 // 10 minutes for LLM processing
  };
  
  return timeouts[jobType] || 60000;
}

// Progress tracking helpers
export function createProgressUpdate(
  uploadId: string,
  phase: string,
  progress: number,
  message: string,
  metadata?: Record<string, unknown>
): JobProgress {
  return {
    upload_id: uploadId,
    phase,
    progress: Math.max(0, Math.min(100, progress)),
    message,
    timestamp: new Date().toISOString(),
    metadata
  };
}

export function calculateOverallProgress(phase: string, phaseProgress: number): number {
  const phaseWeights = {
    ingest: { start: 0, weight: 5 },
    extract: { start: 5, weight: 25 },
    cards: { start: 30, weight: 65 },
    complete: { start: 95, weight: 5 }
  };
  
  const phaseInfo = phaseWeights[phase as keyof typeof phaseWeights];
  if (!phaseInfo) return 0;
  
  return phaseInfo.start + (phaseProgress / 100) * phaseInfo.weight;
}

// Error handling helpers
export function shouldRetryJob(error: Error, attemptNumber: number, maxAttempts: number): boolean {
  if (attemptNumber >= maxAttempts) return false;
  
  const message = error.message.toLowerCase();
  
  // Don't retry on these errors
  const nonRetriableErrors = [
    'invalid file format',
    'file too large',
    'unauthorized',
    'forbidden',
    'not found',
    'bad request'
  ];
  
  return !nonRetriableErrors.some(err => message.includes(err));
}

export function getRetryDelay(attemptNumber: number, baseDelay: number = 2000): number {
  return Math.min(baseDelay * Math.pow(2, attemptNumber - 1), 30000);
}