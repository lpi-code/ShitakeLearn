import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    // Parse request body
    const body = await request.json();
    const { filename, content_type, content_length } = body;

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

    // Generate local storage path
    const uploadId = `simple-${Date.now()}`;
    const localPath = `/tmp/shitake-uploads/${user.id}/${uploadId}`;
    
    // Simple response without any database calls
    const response = {
      upload_id: uploadId,
      upload_url: `/api/files/${uploadId}`,
      file_url: `/api/files/${uploadId}`,
      local_path: localPath,
      expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      user_id: user.id,
      filename: filename,
      mock: true,
      message: "Simple upload test - using local /tmp storage"
    };

    return NextResponse.json(response);

  } catch (error) {
    console.error('Simple upload error:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
