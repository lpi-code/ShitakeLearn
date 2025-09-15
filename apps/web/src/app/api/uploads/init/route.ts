import { NextRequest, NextResponse } from 'next/server';
import { createRouteHandlerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { 
  CreateUploadRequestSchema, 
  CreateUploadResponseSchema,
  generateStoragePath,
  validateFileSize
} from '@shitake-learn/shared';

export async function POST(request: NextRequest) {
  try {
    // Parse request body
    const body = await request.json();
    const validatedData = CreateUploadRequestSchema.parse(body);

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

    // Validate file size
    if (!validateFileSize(validatedData.content_length)) {
      return NextResponse.json(
        { error: 'File size exceeds maximum limit (50MB)' },
        { status: 400 }
      );
    }

    // Check rate limits
    const { data: rateLimitCheck } = await supabase.rpc('check_rate_limit', {
      p_user_id: user.id,
      p_endpoint: 'uploads',
      p_window_type: 'hour',
      p_limit: 10, // 10 uploads per hour for free users
    });

    if (!rateLimitCheck) {
      return NextResponse.json(
        { error: 'Rate limit exceeded. Please try again later.' },
        { status: 429 }
      );
    }

    // Generate upload ID and storage path
    const uploadId = crypto.randomUUID();
    const extension = validatedData.filename.split('.').pop() || 'bin';
    const storagePath = generateStoragePath(user.id, uploadId, 'source', extension);

    // Create upload record
    const { error: insertError } = await supabase
      .from('uploads')
      .insert({
        id: uploadId,
        user_id: user.id,
        source_file_path: storagePath,
        source_mime: validatedData.content_type,
        status: 'uploaded',
        lang_src: 'en', // Will be updated in complete step
        lang_tgt: 'en', // Will be updated in complete step
        meta: {
          filename: validatedData.filename,
          size: validatedData.content_length,
        },
        stats: {},
      });

    if (insertError) {
      console.error('Database insert error:', insertError);
      return NextResponse.json(
        { error: 'Failed to create upload record' },
        { status: 500 }
      );
    }

    // Generate signed upload URL
    const { data: signedUrlData, error: urlError } = await supabase.storage
      .from('uploads')
      .createSignedUploadUrl(storagePath, {
        upsert: true,
      });

    if (urlError || !signedUrlData) {
      console.error('Storage URL generation error:', urlError);
      return NextResponse.json(
        { error: 'Failed to generate upload URL' },
        { status: 500 }
      );
    }

    // Log initial event
    await supabase.rpc('log_event', {
      p_upload_id: uploadId,
      p_phase: 'ingest',
      p_message: 'Upload initialized',
      p_level: 'info',
      p_metadata: {
        filename: validatedData.filename,
        size: validatedData.content_length,
        type: validatedData.content_type,
      },
    });

    const response: CreateUploadResponseSchema = {
      upload_id: uploadId,
      upload_url: signedUrlData.signedUrl,
      expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(), // 1 hour
    };

    return NextResponse.json(response);

  } catch (error) {
    console.error('Upload init error:', error);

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