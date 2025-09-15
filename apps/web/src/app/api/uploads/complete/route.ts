import { NextRequest, NextResponse } from 'next/server';
import { createRouteHandlerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { Redis } from '@upstash/redis';
import { Queue } from 'bullmq';
import {
  CompleteUploadRequestSchema,
  QUEUE_NAMES,
  JOB_OPTIONS,
  IngestJob,
  computeContentHash
} from '@shitake-learn/shared';

// Initialize Redis connection
const redis = new Redis({
  url: process.env.UPSTASH_REDIS_URL!,
  token: process.env.UPSTASH_REDIS_TOKEN!,
});

// Initialize BullMQ queue
const ingestQueue = new Queue(QUEUE_NAMES.INGEST, {
  connection: {
    host: process.env.UPSTASH_REDIS_URL!.replace('redis://', '').split('@')[1].split(':')[0],
    port: parseInt(process.env.UPSTASH_REDIS_URL!.split(':')[2] || '6379'),
    password: process.env.UPSTASH_REDIS_TOKEN!,
  },
});

export async function POST(request: NextRequest) {
  try {
    // Parse request body
    const body = await request.json();
    const validatedData = CompleteUploadRequestSchema.parse(body);

    // Create Supabase client
    const cookieStore = cookies();
    const supabase = createRouteHandlerClient({ cookies: () => cookieStore });

    // Get authenticated user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Get upload record and verify ownership
    const { data: upload, error: fetchError } = await supabase
      .from('uploads')
      .select('*')
      .eq('id', validatedData.upload_id)
      .eq('user_id', user.id)
      .single();

    if (fetchError || !upload) {
      return NextResponse.json(
        { error: 'Upload not found or access denied' },
        { status: 404 }
      );
    }

    if (upload.status !== 'uploaded') {
      return NextResponse.json(
        { error: 'Upload is not in a valid state for completion' },
        { status: 400 }
      );
    }

    // Get file metadata for content hash
    const { data: fileData, error: fileError } = await supabase.storage
      .from('uploads')
      .download(upload.source_file_path);

    let contentHash = null;
    if (fileData) {
      const arrayBuffer = await fileData.arrayBuffer();
      contentHash = computeContentHash(Buffer.from(arrayBuffer));
    }

    // Check if we've processed this content before (deduplication)
    if (contentHash) {
      const { data: existingOutput } = await supabase
        .from('uploads')
        .select(`
          id,
          content_hash,
          status,
          outputs (*)
        `)
        .eq('content_hash', contentHash)
        .eq('status', 'done')
        .eq('lang_src', validatedData.lang_src)
        .eq('lang_tgt', validatedData.lang_tgt)
        .not('id', 'eq', validatedData.upload_id)
        .limit(1)
        .single();

      if (existingOutput?.outputs?.length > 0) {
        // Copy existing output
        const existingOutputData = existingOutput.outputs[0];
        
        const { error: copyError } = await supabase
          .from('outputs')
          .insert({
            upload_id: validatedData.upload_id,
            markdown_path: existingOutputData.markdown_path,
            card_count: existingOutputData.card_count,
            glossary_json: existingOutputData.glossary_json,
            dedupe_stats: {
              ...existingOutputData.dedupe_stats,
              deduplicated_from: existingOutput.id,
            },
            model_used: existingOutputData.model_used,
          });

        if (!copyError) {
          // Update upload status directly to done
          await supabase.rpc('update_upload_status', {
            p_upload_id: validatedData.upload_id,
            p_status: 'done',
            p_message: 'Completed using cached results',
            p_stats: { cached: true, original_upload_id: existingOutput.id },
          });

          return NextResponse.json({ success: true, cached: true });
        }
      }
    }

    // Update upload with language settings and content hash
    const { error: updateError } = await supabase
      .from('uploads')
      .update({
        lang_src: validatedData.lang_src,
        lang_tgt: validatedData.lang_tgt,
        subject: validatedData.subject,
        content_hash: contentHash,
        status: 'queued',
      })
      .eq('id', validatedData.upload_id);

    if (updateError) {
      console.error('Update upload error:', updateError);
      return NextResponse.json(
        { error: 'Failed to update upload' },
        { status: 500 }
      );
    }

    // Create ingest job
    const ingestJobData: IngestJob = {
      upload_id: validatedData.upload_id,
      source_file_path: upload.source_file_path,
      content_type: upload.source_mime,
    };

    await ingestQueue.add(
      'process-upload',
      ingestJobData,
      {
        ...JOB_OPTIONS.ingest,
        jobId: `ingest-${validatedData.upload_id}`,
      }
    );

    // Log completion event
    await supabase.rpc('log_event', {
      p_upload_id: validatedData.upload_id,
      p_phase: 'ingest',
      p_message: 'Upload completed, processing started',
      p_level: 'info',
      p_metadata: {
        lang_src: validatedData.lang_src,
        lang_tgt: validatedData.lang_tgt,
        subject: validatedData.subject,
        content_hash: contentHash,
      },
    });

    return NextResponse.json({ success: true });

  } catch (error) {
    console.error('Upload complete error:', error);

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid request data', details: error.errors },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}