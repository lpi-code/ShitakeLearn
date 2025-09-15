import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { StreamlinedProcessor } from '@/services/streamlined-processor';
import { LanguageCode } from '@shitake-learn/shared';

// Request validation schema
const ProcessRequestSchema = z.object({
  langSrc: z.string().min(2).max(3),
  langTgt: z.string().min(2).max(3),
  subject: z.string().optional(),
});

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  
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
        { error: 'Unauthorized - Please sign in to process files' },
        { status: 401 }
      );
    }

    // Parse form data
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const langSrc = formData.get('langSrc') as string;
    const langTgt = formData.get('langTgt') as string;
    const subject = formData.get('subject') as string | null;

    if (!file) {
      return NextResponse.json(
        { error: 'No file provided' },
        { status: 400 }
      );
    }

    // Validate request data
    const validatedData = ProcessRequestSchema.parse({
      langSrc,
      langTgt,
      subject: subject || undefined,
    });

    // Validate file size (50MB limit)
    const maxSize = 50 * 1024 * 1024;
    if (file.size > maxSize) {
      return NextResponse.json(
        { error: 'File size exceeds maximum limit (50MB)' },
        { status: 400 }
      );
    }

    // Validate file type
    const supportedTypes = [
      'text/plain',
      'text/markdown',
      'application/pdf',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'image/png',
      'image/jpeg',
      'image/gif',
      'image/bmp',
      'image/tiff',
    ];

    if (!supportedTypes.includes(file.type)) {
      return NextResponse.json(
        { error: `Unsupported file type: ${file.type}` },
        { status: 400 }
      );
    }

    console.log(`Processing file: ${file.name} (${file.size} bytes, ${file.type}) for user ${user.id}`);

    // Create a readable stream for Server-Sent Events
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          // Initialize streamlined processor
          const processor = new StreamlinedProcessor();

          // Process the file with progress callbacks
          const result = await processor.process({
            file,
            fileName: file.name,
            contentType: file.type,
            langSrc: validatedData.langSrc as LanguageCode,
            langTgt: validatedData.langTgt as LanguageCode,
            subject: validatedData.subject,
            userId: user.id,
            onProgress: (progress: number, message: string) => {
              const progressData = {
                type: 'progress',
                progress,
                message,
                timestamp: Date.now(),
              };
              controller.enqueue(encoder.encode(`data: ${JSON.stringify(progressData)}\n\n`));
            },
          });

          const totalTime = Date.now() - startTime;

          if (!result.success) {
            const errorData = {
              type: 'error',
              error: result.error || 'Processing failed',
              processingTime: totalTime,
            };
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(errorData)}\n\n`));
          } else {
            // Send final result
            const completeData = {
              type: 'complete',
              success: true,
              cardsMarkdown: result.cardsMarkdown,
              cardCount: result.cardCount,
              glossarySize: result.glossarySize,
              modelUsed: result.modelUsed,
              tokensUsed: result.tokensUsed,
              fromCache: result.fromCache,
              processingTimeMs: totalTime,
              metadata: result.metadata,
            };
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(completeData)}\n\n`));
          }

          controller.close();

        } catch (error) {
          const errorData = {
            type: 'error',
            error: error instanceof Error ? error.message : 'Processing failed',
            processingTime: Date.now() - startTime,
          };
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(errorData)}\n\n`));
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      },
    });

  } catch (error) {
    console.error('Streaming processing error:', error);
    const totalTime = Date.now() - startTime;

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { 
          error: 'Invalid request data', 
          details: error.errors,
          processingTime: totalTime,
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { 
        error: 'Internal server error',
        processingTime: totalTime,
      },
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