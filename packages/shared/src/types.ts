import { z } from 'zod';

// Database Enums
export const UploadStatusSchema = z.enum([
  'uploaded',
  'queued', 
  'extracting',
  'ocr_local',
  'ocr_paddle', 
  'ocr_cloud',
  'chunking',
  'llm_pass1',
  'llm_pass2',
  'dedup',
  'done',
  'error'
]);

export const JobPhaseSchema = z.enum([
  'ingest',
  'extract', 
  'cards',
  'error'
]);

export const MimeTypeSchema = z.enum([
  'application/pdf',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/bmp',
  'image/tiff',
  'text/plain',
  'text/markdown',
  'application/rtf'
]);

export const LanguageCodeSchema = z.enum([
  'en', 'es', 'fr', 'de', 'it', 'pt', 'zh', 'ja', 'ko', 'ar', 'ru'
]);

// Type exports
export type UploadStatus = z.infer<typeof UploadStatusSchema>;
export type JobPhase = z.infer<typeof JobPhaseSchema>;
export type MimeType = z.infer<typeof MimeTypeSchema>;
export type LanguageCode = z.infer<typeof LanguageCodeSchema>;

// Database Types
export const UserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime()
});

export const UploadSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  status: UploadStatusSchema,
  source_file_path: z.string(),
  source_mime: MimeTypeSchema,
  content_hash: z.string().optional(),
  meta: z.record(z.unknown()).optional(),
  lang_src: LanguageCodeSchema,
  lang_tgt: LanguageCodeSchema,
  stats: z.record(z.unknown()).optional(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime()
});

export const OutputSchema = z.object({
  id: z.string().uuid(),
  upload_id: z.string().uuid(),
  markdown_path: z.string(),
  card_count: z.number().int().positive(),
  glossary_json: z.record(z.unknown()),
  dedupe_stats: z.record(z.unknown()).optional(),
  created_at: z.string().datetime()
});

export const FeatureFlagSchema = z.object({
  key: z.string(),
  value: z.record(z.unknown()),
  updated_at: z.string().datetime()
});

export const EventSchema = z.object({
  id: z.string().uuid(),
  upload_id: z.string().uuid(),
  phase: JobPhaseSchema,
  message: z.string(),
  metadata: z.record(z.unknown()).optional(),
  ts: z.string().datetime()
});

export const RateLimitSchema = z.object({
  user_id: z.string().uuid(),
  endpoint: z.string(),
  count: z.number().int().nonnegative(),
  window_start: z.string().datetime(),
  created_at: z.string().datetime()
});

// API Request/Response Types
export const CreateUploadRequestSchema = z.object({
  filename: z.string().min(1).max(255),
  content_type: MimeTypeSchema,
  content_length: z.number().int().positive().max(50 * 1024 * 1024) // 50MB max
});

export const CreateUploadResponseSchema = z.object({
  upload_id: z.string().uuid(),
  upload_url: z.string().url(),
  expires_at: z.string().datetime()
});

export const CompleteUploadRequestSchema = z.object({
  upload_id: z.string().uuid(),
  lang_src: LanguageCodeSchema,
  lang_tgt: LanguageCodeSchema,
  subject: z.string().optional()
});

export const GetUploadResponseSchema = z.object({
  upload: UploadSchema,
  output: OutputSchema.optional(),
  events: z.array(EventSchema),
  download_url: z.string().url().optional()
});

export const HistoryResponseSchema = z.object({
  uploads: z.array(UploadSchema.extend({
    output: OutputSchema.optional()
  })),
  pagination: z.object({
    total: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    limit: z.number().int().positive(),
    has_next: z.boolean()
  })
});

export const HealthResponseSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'down']),
  timestamp: z.string().datetime(),
  services: z.object({
    database: z.boolean(),
    redis: z.boolean(),
    python_worker: z.boolean(),
    storage: z.boolean()
  }),
  version: z.string()
});

// Queue Job Types
export const IngestJobSchema = z.object({
  upload_id: z.string().uuid(),
  source_file_path: z.string(),
  content_type: MimeTypeSchema
});

export const ExtractJobSchema = z.object({
  upload_id: z.string().uuid(),
  source_file_path: z.string(),
  content_type: MimeTypeSchema,
  lang_src: LanguageCodeSchema,
  output_path: z.string()
});

export const CardsJobSchema = z.object({
  upload_id: z.string().uuid(),
  extracted_text_path: z.string(),
  lang_src: LanguageCodeSchema,
  lang_tgt: LanguageCodeSchema,
  subject: z.string().optional(),
  model_version: z.string()
});

// LLM Types
export const GlossaryTermSchema = z.object({
  source: z.string(),
  target: z.string(),
  pos: z.string().optional(),
  note: z.string().optional()
});

export const GlossaryResponseSchema = z.object({
  terms: z.array(GlossaryTermSchema)
});

export const FlashcardSchema = z.object({
  question: z.string(),
  answer: z.string(),
  source_text: z.string().optional()
});

// Canary and Model Selection
export const ModelConfigSchema = z.object({
  llm_default: z.string(),
  canary: z.record(z.number().min(0).max(1)).optional()
});

export const ModelChoiceSchema = z.object({
  model: z.string(),
  is_canary: z.boolean(),
  timestamp: z.string().datetime()
});

// Export all types
export type User = z.infer<typeof UserSchema>;
export type Upload = z.infer<typeof UploadSchema>;
export type Output = z.infer<typeof OutputSchema>;
export type FeatureFlag = z.infer<typeof FeatureFlagSchema>;
export type Event = z.infer<typeof EventSchema>;
export type RateLimit = z.infer<typeof RateLimitSchema>;
export type CreateUploadRequest = z.infer<typeof CreateUploadRequestSchema>;
export type CreateUploadResponse = z.infer<typeof CreateUploadResponseSchema>;
export type CompleteUploadRequest = z.infer<typeof CompleteUploadRequestSchema>;
export type GetUploadResponse = z.infer<typeof GetUploadResponseSchema>;
export type HistoryResponse = z.infer<typeof HistoryResponseSchema>;
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
export type IngestJob = z.infer<typeof IngestJobSchema>;
export type ExtractJob = z.infer<typeof ExtractJobSchema>;
export type CardsJob = z.infer<typeof CardsJobSchema>;
export type GlossaryTerm = z.infer<typeof GlossaryTermSchema>;
export type GlossaryResponse = z.infer<typeof GlossaryResponseSchema>;
export type Flashcard = z.infer<typeof FlashcardSchema>;
export type ModelConfig = z.infer<typeof ModelConfigSchema>;
export type ModelChoice = z.infer<typeof ModelChoiceSchema>;
