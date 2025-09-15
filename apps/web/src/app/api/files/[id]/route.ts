import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { mkdir, readFile, stat, writeFile } from 'fs/promises';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { join } from 'path';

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

    const fileId = params.id;
    
    // Determine the type of upload based on the ID prefix
    const isMockUpload = fileId.startsWith('mock-');
    const isSimpleUpload = fileId.startsWith('simple-');
    
    let filePath: string;
    
    if (isMockUpload) {
      // For mock uploads, create a simple text file
      const mockDir = `/tmp/shitake-uploads/mock`;
      filePath = join(mockDir, fileId);
      
      // Create mock file if it doesn't exist
      try {
        await mkdir(mockDir, { recursive: true });
        const mockContent = `Mock file content for upload ID: ${fileId}\nCreated at: ${new Date().toISOString()}\nThis is a development mock file.`;
        await writeFile(filePath, mockContent);
      } catch (error) {
        console.error('Error creating mock file:', error);
      }
    } else if (isSimpleUpload) {
      // For simple uploads, create a simple text file
      const localDir = `/tmp/shitake-uploads/${user.id}`;
      filePath = join(localDir, fileId);
      
      // Create simple file if it doesn't exist
      try {
        await mkdir(localDir, { recursive: true });
        const simpleContent = `Simple upload test file for ID: ${fileId}\nCreated at: ${new Date().toISOString()}\nUser: ${user.id}`;
        await writeFile(filePath, simpleContent);
      } catch (error) {
        console.error('Error creating simple file:', error);
      }
    } else {
      // For real uploads, look in user's directory
      const localDir = `/tmp/shitake-uploads/${user.id}`;
      
      // Try to find the file by looking for files that start with the file ID
      // This is a simple approach - in production you might want to store file metadata in a database
      try {
        // For now, we'll assume the file ID is the upload ID part before the filename
        // You might need to adjust this logic based on your file naming convention
        const { readdir } = await import('fs/promises');
        const files = await readdir(localDir);
        const matchingFile = files.find(file => file.startsWith(fileId));
        
        if (!matchingFile) {
          return NextResponse.json(
            { error: 'File not found' },
            { status: 404 }
          );
        }
        
        filePath = join(localDir, matchingFile);
      } catch (error) {
        return NextResponse.json(
          { error: 'File not found' },
          { status: 404 }
        );
      }
    }

    // Check if file exists and get stats
    try {
      const stats = await stat(filePath);
      
      // Read the file
      const fileBuffer = await readFile(filePath);
      
      // Determine content type based on file extension
      const ext = filePath.split('.').pop()?.toLowerCase();
      let contentType = 'application/octet-stream';
      
      switch (ext) {
        case 'txt':
          contentType = 'text/plain';
          break;
        case 'pdf':
          contentType = 'application/pdf';
          break;
        case 'jpg':
        case 'jpeg':
          contentType = 'image/jpeg';
          break;
        case 'png':
          contentType = 'image/png';
          break;
        case 'gif':
          contentType = 'image/gif';
          break;
        case 'mp4':
          contentType = 'video/mp4';
          break;
        case 'mp3':
          contentType = 'audio/mpeg';
          break;
        case 'zip':
          contentType = 'application/zip';
          break;
        case 'doc':
          contentType = 'application/msword';
          break;
        case 'docx':
          contentType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
          break;
        case 'xls':
          contentType = 'application/vnd.ms-excel';
          break;
        case 'xlsx':
          contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
          break;
        case 'ppt':
          contentType = 'application/vnd.ms-powerpoint';
          break;
        case 'pptx':
          contentType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
          break;
      }

      // Return the file with appropriate headers
      return new NextResponse(fileBuffer, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Content-Length': stats.size.toString(),
          'Cache-Control': 'private, max-age=3600', // Cache for 1 hour
          'Content-Disposition': `inline; filename="${filePath.split('/').pop()}"`,
        },
      });
      
    } catch (error) {
      console.error('Error reading file:', error);
      return NextResponse.json(
        { error: 'Error reading file' },
        { status: 500 }
      );
    }

  } catch (error) {
    console.error('File serving error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// Handle other HTTP methods
export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  return NextResponse.json(
    { error: 'Method not allowed. Use GET to retrieve files.' },
    { status: 405 }
  );
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  return NextResponse.json(
    { error: 'Method not allowed. Use GET to retrieve files.' },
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
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}
