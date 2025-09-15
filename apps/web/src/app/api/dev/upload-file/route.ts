import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { mkdir, writeFile } from 'fs/promises';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { join } from 'path';

export async function POST(request: NextRequest) {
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
        { error: 'Unauthorized - Please sign in to upload files' },
        { status: 401 }
      );
    }

    // Parse form data
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const filename = formData.get('filename') as string;

    if (!file) {
      return NextResponse.json(
        { error: 'No file provided' },
        { status: 400 }
      );
    }

    // Generate local storage path
    const uploadId = `file-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const localDir = `/tmp/shitake-uploads/${user.id}`;
    const localPath = join(localDir, `${uploadId}-${filename || file.name}`);

    // Ensure directory exists
    await mkdir(localDir, { recursive: true });

    // Convert file to buffer and write to local storage
    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(localPath, buffer);

    const response = {
      upload_id: uploadId,
      file_url: `/api/files/${uploadId}`,
      local_path: localPath,
      filename: filename || file.name,
      size: file.size,
      type: file.type,
      user_id: user.id,
      message: "File successfully uploaded to local /tmp storage"
    };

    return NextResponse.json(response);

  } catch (error) {
    console.error('File upload error:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
