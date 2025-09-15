import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const MockUploadRequestSchema = z.object({
  filename: z.string().min(1),
  content_type: z.string().min(1),
  content_length: z.number().positive(),
});

export async function POST(request: NextRequest) {
  try {
    // Parse request body
    const body = await request.json();
    const validatedData = MockUploadRequestSchema.parse(body);

    // Simulate processing delay
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Generate mock upload ID and local path
    const uploadId = `mock-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const localPath = `/tmp/shitake-uploads/mock/${uploadId}`;
    
    // Mock response
    const response = {
      upload_id: uploadId,
      upload_url: `/api/files/${uploadId}`,
      file_url: `/api/files/${uploadId}`,
      local_path: localPath,
      expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(), // 1 hour
      mock: true,
      message: "Development mode - using local /tmp storage"
    };

    return NextResponse.json(response);

  } catch (error) {
    console.error('Mock upload error:', error);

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
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}
