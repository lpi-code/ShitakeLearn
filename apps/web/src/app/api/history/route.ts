import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { HistoryResponseSchema } from '@shitake-learn/shared';

const querySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  status: z.string().optional(),
});

export async function GET(request: NextRequest) {
  try {
    // Parse query parameters
    const { searchParams } = new URL(request.url);
    const query = querySchema.parse({
      page: searchParams.get('page'),
      limit: searchParams.get('limit'),
      status: searchParams.get('status'),
    });

    // Create Supabase client
    const cookieStore = cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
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

    // Build query
    let uploadsQuery = supabase
      .from('uploads')
      .select(`
        *,
        outputs (*)
      `, { count: 'exact' })
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    // Add status filter if provided
    if (query.status) {
      uploadsQuery = uploadsQuery.eq('status', query.status);
    }

    // Add pagination
    const offset = (query.page - 1) * query.limit;
    uploadsQuery = uploadsQuery.range(offset, offset + query.limit - 1);

    // Execute query
    const { data: uploads, error: fetchError, count } = await uploadsQuery;

    if (fetchError) {
      console.error('History fetch error:', fetchError);
      return NextResponse.json(
        { error: 'Failed to fetch upload history' },
        { status: 500 }
      );
    }

    const totalCount = count || 0;
    const hasNext = offset + query.limit < totalCount;

    const response: HistoryResponseSchema = {
      uploads: (uploads || []).map(upload => ({
        id: upload.id,
        user_id: upload.user_id,
        status: upload.status,
        source_file_path: upload.source_file_path,
        source_mime: upload.source_mime,
        content_hash: upload.content_hash,
        meta: upload.meta || {},
        lang_src: upload.lang_src,
        lang_tgt: upload.lang_tgt,
        stats: upload.stats || {},
        created_at: upload.created_at,
        updated_at: upload.updated_at,
        output: upload.outputs?.[0] ? {
          id: upload.outputs[0].id,
          upload_id: upload.outputs[0].upload_id,
          markdown_path: upload.outputs[0].markdown_path,
          card_count: upload.outputs[0].card_count,
          glossary_json: upload.outputs[0].glossary_json || {},
          dedupe_stats: upload.outputs[0].dedupe_stats || {},
          created_at: upload.outputs[0].created_at,
        } : undefined,
      })),
      pagination: {
        total: totalCount,
        page: query.page,
        limit: query.limit,
        has_next: hasNext,
      },
    };

    return NextResponse.json(response);

  } catch (error) {
    console.error('History error:', error);

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid query parameters', details: error.errors },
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
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}
