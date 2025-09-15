import { SupabaseClient } from '@supabase/supabase-js';
import { Redis } from '@upstash/redis';
import { Queue } from 'bullmq';
import { 
  IngestJob, 
  IngestResult, 
  ExtractJob,
  QUEUE_NAMES,
  JOB_OPTIONS,
  generateStoragePath 
} from '@shitake-learn/shared';
import { logger, logJobStart, logJobComplete, logJobError } from '../lib/logger';

export class IngestWorker {
  private extractQueue: Queue;

  constructor(
    private supabase: SupabaseClient,
    private redis: Redis
  ) {
    this.extractQueue = new Queue(QUEUE_NAMES.EXTRACT, {
      connection: {
        host: process.env.UPSTASH_REDIS_URL!.replace('redis://', '').split('@')[1].split(':')[0],
        port: parseInt(process.env.UPSTASH_REDIS_URL!.split(':')[2] || '6379'),
        password: process.env.UPSTASH_REDIS_TOKEN!,
      },
    });
  }

  async process(jobData: IngestJob): Promise<IngestResult> {
    const startTime = Date.now();
    logJobStart('ingest', jobData.upload_id, jobData);

    try {
      // Get upload record
      const { data: upload, error: fetchError } = await this.supabase
        .from('uploads')
        .select('*')
        .eq('id', jobData.upload_id)
        .single();

      if (fetchError || !upload) {
        throw new Error(`Failed to fetch upload record: ${fetchError?.message}`);
      }

      // Update status to queued
      await this.supabase.rpc('update_upload_status', {
        p_upload_id: jobData.upload_id,
        p_status: 'queued',
        p_message: 'File ingested, determining processing method',
      });

      // Determine processing path based on file type
      const needsExtraction = this.needsTextExtraction(jobData.content_type);
      
      let nextQueue: string;
      let result: IngestResult;

      if (needsExtraction) {
        // Route to Python worker for text extraction
        nextQueue = QUEUE_NAMES.EXTRACT;
        
        // Generate output path for extracted text
        const extractedTextPath = generateStoragePath(
          upload.user_id,
          jobData.upload_id,
          'extracted',
          'txt'
        );

        const extractJob: ExtractJob = {
          upload_id: jobData.upload_id,
          source_file_path: jobData.source_file_path,
          content_type: jobData.content_type,
          lang_src: upload.lang_src,
          output_path: extractedTextPath,
        };

        // Enqueue extraction job
        await this.extractQueue.add(
          'extract-text',
          extractJob,
          {
            ...JOB_OPTIONS.extract,
            jobId: `extract-${jobData.upload_id}`,
          }
        );

        // Update status
        await this.supabase.rpc('update_upload_status', {
          p_upload_id: jobData.upload_id,
          p_status: 'extracting',
          p_message: 'Queued for text extraction',
        });

        result = {
          success: true,
          next_queue: nextQueue,
          metadata: {
            extraction_method: this.getExtractionMethod(jobData.content_type),
            extracted_text_path: extractedTextPath,
          },
        };

      } else {
        // For text files, skip extraction and go directly to cards
        nextQueue = QUEUE_NAMES.CARDS;
        
        // For plain text files, we can use the source file directly
        // or copy it to the extracted location for consistency
        const extractedTextPath = generateStoragePath(
          upload.user_id,
          jobData.upload_id,
          'extracted',
          'txt'
        );

        try {
          // Download the source file
          const { data: fileData, error: downloadError } = await this.supabase.storage
            .from('uploads')
            .download(jobData.source_file_path);

          if (downloadError || !fileData) {
            throw new Error(`Failed to download source file: ${downloadError?.message}`);
          }

          // Upload as extracted text
          const { error: uploadError } = await this.supabase.storage
            .from('uploads')
            .upload(extractedTextPath, fileData, {
              contentType: 'text/plain',
              upsert: true,
            });

          if (uploadError) {
            throw new Error(`Failed to upload extracted text: ${uploadError.message}`);
          }

          // Update status and proceed to cards generation
          await this.supabase.rpc('update_upload_status', {
            p_upload_id: jobData.upload_id,
            p_status: 'chunking',
            p_message: 'Text file processed, ready for cards generation',
          });

          // Enqueue cards job directly
          const cardsQueue = new Queue(QUEUE_NAMES.CARDS, {
            connection: {
              host: process.env.UPSTASH_REDIS_URL!.replace('redis://', '').split('@')[1].split(':')[0],
              port: parseInt(process.env.UPSTASH_REDIS_URL!.split(':')[2] || '6379'),
              password: process.env.UPSTASH_REDIS_TOKEN!,
            },
          });

          await cardsQueue.add(
            'generate-cards',
            {
              upload_id: jobData.upload_id,
              extracted_text_path: extractedTextPath,
              lang_src: upload.lang_src,
              lang_tgt: upload.lang_tgt,
              subject: upload.subject,
              model_version: 'default', // Will be determined by model selector
            },
            {
              ...JOB_OPTIONS.cards,
              jobId: `cards-${jobData.upload_id}`,
            }
          );

        } catch (error) {
          logger.error('Failed to process text file', { 
            uploadId: jobData.upload_id,
            error: error instanceof Error ? error.message : String(error)
          });
          throw error;
        }

        result = {
          success: true,
          next_queue: nextQueue,
          metadata: {
            extraction_method: 'direct',
            extracted_text_path: extractedTextPath,
            skipped_extraction: true,
          },
        };
      }

      // Log completion
      const duration = Date.now() - startTime;
      logJobComplete('ingest', jobData.upload_id, result, duration);

      // Log to Supabase
      await this.supabase.rpc('log_event', {
        p_upload_id: jobData.upload_id,
        p_phase: 'ingest',
        p_message: `Ingest completed, routed to ${nextQueue}`,
        p_level: 'info',
        p_metadata: {
          duration_ms: duration,
          next_queue: nextQueue,
          processing_method: result.metadata?.extraction_method || 'unknown',
        },
      });

      return result;

    } catch (error) {
      const duration = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      logJobError('ingest', jobData.upload_id, error as Error, jobData);

      // Update upload status to error
      await this.supabase.rpc('update_upload_status', {
        p_upload_id: jobData.upload_id,
        p_status: 'error',
        p_message: `Ingest failed: ${errorMessage}`,
        p_error_message: errorMessage,
      });

      return {
        success: false,
        next_queue: '',
        error: errorMessage,
        metadata: {
          duration_ms: duration,
        },
      };
    }
  }

  private needsTextExtraction(contentType: string): boolean {
    const extractionTypes = [
      'application/pdf',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'image/png',
      'image/jpeg',
      'image/gif',
      'image/bmp',
      'image/tiff',
    ];

    return extractionTypes.includes(contentType);
  }

  private getExtractionMethod(contentType: string): string {
    switch (contentType) {
      case 'application/pdf':
        return 'pdf_extraction';
      case 'application/vnd.ms-powerpoint':
      case 'application/vnd.openxmlformats-officedocument.presentationml.presentation':
        return 'pptx_extraction';
      case 'image/png':
      case 'image/jpeg':
      case 'image/gif':
      case 'image/bmp':
      case 'image/tiff':
        return 'ocr_extraction';
      default:
        return 'direct_text';
    }
  }
}
