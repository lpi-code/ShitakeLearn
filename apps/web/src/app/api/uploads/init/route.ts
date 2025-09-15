import {
  CreateUploadRequestSchema,
  generateStoragePath,
  validateFileSize
} from '@shitake-learn/shared';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

export async function POST(request: NextRequest) {
  try {
    // Parse request body
    const body = await request.json();
    const validatedData = CreateUploadRequestSchema.parse(body);

    // Create Supabase client with anon key for user authentication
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
      console.log('Auth error:', authError);
      console.log('User:', user);
      return NextResponse.json(
        { error: 'Unauthorized - Please sign in to upload files' },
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

    // TODO: Implement rate limiting when database is set up
    // For now, skip rate limiting in development
    console.log(`User ${user.id} attempting upload - rate limiting disabled in dev mode`);

    // Generate upload ID and storage path
    const uploadId = crypto.randomUUID();
    const extension = validatedData.filename.split('.').pop() || 'bin';
    const storagePath = generateStoragePath(user.id, uploadId, 'source', extension);

    // TODO: Create upload record in database when Supabase is set up
    // For now, skip database operations in development
    console.log(`Mock upload record created for user ${user.id}: ${uploadId}`);

    // TODO: Generate signed upload URL when Supabase storage is set up
    // For now, use local /tmp storage for development
    const localPath = `/tmp/shitake-uploads/${user.id}/${uploadId}`;
    const uploadUrl = `/api/uploads/${uploadId}`;
    const fileUrl = `/api/files/${uploadId}`;
    console.log(`Local storage path generated: ${localPath}`);

    // Development mode: Skip database operations
    console.log(`Mock upload record created for user ${user.id}: ${uploadId}`);

    const response = {
      upload_id: uploadId,
      upload_url: uploadUrl,
      file_url: fileUrl,
      local_path: localPath,
      expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(), // 1 hour
      mock: true,
      message: "Development mode - using local /tmp storage"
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
