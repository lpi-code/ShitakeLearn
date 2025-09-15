import {
  CompleteUploadRequestSchema,
  IngestJob,
  JOB_OPTIONS,
  QUEUE_NAMES,
  computeContentHash
} from '@shitake-learn/shared';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { Redis } from '@upstash/redis';
import { Queue } from 'bullmq';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

// Initialize Redis client (only if configured)
let redis: Redis | null = null;

if (process.env.UPSTASH_REDIS_URL && process.env.UPSTASH_REDIS_TOKEN) {
  try {
    redis = new Redis({
      url: process.env.UPSTASH_REDIS_URL,
      token: process.env.UPSTASH_REDIS_TOKEN,
    });
  } catch (error) {
    console.warn('Failed to initialize Redis client:', error);
  }
}

// Initialize BullMQ queue (only if Redis is configured)
let ingestQueue: Queue | null = null;

if (process.env.UPSTASH_REDIS_URL && process.env.UPSTASH_REDIS_TOKEN) {
  try {
    const redisUrl = process.env.UPSTASH_REDIS_URL;
    const host = redisUrl.replace('redis://', '').split('@')[1]?.split(':')[0];
    const port = parseInt(redisUrl.split(':')[2] || '6379');
    const password = process.env.UPSTASH_REDIS_TOKEN;

    if (host) {
      ingestQueue = new Queue(QUEUE_NAMES.INGEST, {
        connection: {
          host,
          port,
          password,
        },
      });
    }
  } catch (error) {
    console.warn('Failed to initialize Redis queue:', error);
  }
}

export async function POST(request: NextRequest) {
  try {
    // Parse request body
    const body = await request.json();
    const validatedData = CompleteUploadRequestSchema.parse(body);

    // Create Supabase client
    const cookieStore = cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          get(name: string) {
            return cookieStore.get(name)?.value;
          },
          set(name: string, value: string, options: CookieOptions) {
            cookieStore.set({ name, value, ...options });
          },
          remove(name: string, options: CookieOptions) {
            cookieStore.set({ name, value: '', ...options });
          },
        },
      }
    );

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

    // In development mode, check if file exists locally instead of database
    const localPath = `/tmp/shitake-uploads/${user.id}/${validatedData.upload_id}`;
    const fs = await import('fs/promises');
    
    try {
      await fs.access(localPath);
    } catch (error) {
      return NextResponse.json(
        { error: 'Upload file not found' },
        { status: 404 }
      );
    }

    // Create a mock upload object for development
    const upload = {
      id: validatedData.upload_id,
      user_id: user.id,
      source_file_path: localPath,
      status: 'uploaded'
    };

    // Read file for content hash (development mode)
    let contentHash = null;
    try {
      const fileBuffer = await fs.readFile(localPath);
      contentHash = computeContentHash(fileBuffer);
    } catch (error) {
      console.warn('Failed to read file for content hash:', error);
    }

    // Skip deduplication in development mode
    console.log('Development mode: Skipping deduplication check');

    // Development mode: Skip database operations and return success
    console.log('Development mode: Upload completed successfully');
    console.log(`Upload ID: ${validatedData.upload_id}`);
    console.log(`Languages: ${validatedData.lang_src} -> ${validatedData.lang_tgt}`);
    console.log(`File path: ${localPath}`);
    console.log(`Content hash: ${contentHash}`);

    return NextResponse.json({ 
      success: true,
      message: 'Upload completed successfully (development mode)',
      upload_id: validatedData.upload_id,
      lang_src: validatedData.lang_src,
      lang_tgt: validatedData.lang_tgt,
      file_path: localPath,
      content_hash: contentHash
    });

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
