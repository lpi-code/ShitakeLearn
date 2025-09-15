import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { access, mkdir, writeFile } from 'fs/promises';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { join } from 'path';

// Handle file upload via PUT request
export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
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

    const uploadId = params.id;
    
    // Create local storage directory
    const localDir = `/tmp/shitake-uploads/${user.id}`;
    const localPath = join(localDir, uploadId);
    
    // Ensure directory exists
    await mkdir(localDir, { recursive: true });

    // Get the file from the request body
    const fileBuffer = await request.arrayBuffer();
    
    // Write file to local storage
    await writeFile(localPath, Buffer.from(fileBuffer));

    // Development mode: Skip database operations
    console.log(`Development mode: File uploaded successfully for ${uploadId}`);

    console.log(`File uploaded successfully: ${localPath}`);

    return NextResponse.json({
      success: true,
      upload_id: uploadId,
      local_path: localPath,
      message: "File uploaded successfully"
    });

  } catch (error) {
    console.error('File upload error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// Handle status check via GET request
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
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

    const uploadId = params.id;
    const localPath = `/tmp/shitake-uploads/${user.id}/${uploadId}`;
    
    // Check if file exists
    try {
      await access(localPath);
      
      return NextResponse.json({
        upload: {
          id: uploadId,
          user_id: user.id,
          filename: 'uploaded-file',
          content_type: 'application/octet-stream',
          content_length: 0,
          source_file_path: localPath,
          status: 'uploaded',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        },
        output: null,
        events: [],
        download_url: null
      });
    } catch (error) {
      return NextResponse.json(
        { 
          upload: {
            id: uploadId,
            user_id: user.id,
            filename: 'unknown',
            content_type: 'application/octet-stream',
            content_length: 0,
            source_file_path: localPath,
            status: 'not_found',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          },
          output: null,
          events: [],
          download_url: null,
          error: 'File not found' 
        },
        { status: 404 }
      );
    }

  } catch (error) {
    console.error('Upload status check error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// Handle other HTTP methods

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  return NextResponse.json(
    { error: 'Method not allowed. Use PUT to upload files.' },
    { status: 405 }
  );
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  return NextResponse.json(
    { error: 'Method not allowed. File deletion not implemented.' },
    { status: 405 }
  );
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}