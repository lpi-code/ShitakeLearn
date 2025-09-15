import { NextRequest, NextResponse } from 'next/server';
import { createRouteHandlerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { GetUploadResponseSchema } from '@shitake-learn/shared';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const uploadId = params.id;

    if (!uploadId || typeof uploadId !== 'string') {
      return NextResponse.json(
        { error: 'Invalid upload ID' },
        { status: 400 }
      );
    }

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

    // Get upload with related data
    const { data: upload, error: fetchError } = await supabase
      .from('uploads')
      .select(`
        *,
        outputs (*)
      `)
      .eq('id', uploadId)
      .eq('user_id', user.id)
      .single();

    if (fetchError || !upload) {
      return NextResponse.json(
        { error: 'Upload not found or access denied' },
        { status: 404 }
      );
    }

    // Get events for this upload
    const { data: events, error: eventsError } = await supabase
      .from('events')
      .select('*')
      .eq('upload_id', uploadId)
      .order('ts', { ascending: false })
      .limit(50);

    if (eventsError) {
      console.error('Events fetch error:', eventsError);
    }

    // Generate download URL if output is available
    let downloadUrl = null;
    const output = upload.outputs?.[0];
    
    if (output && upload.status === 'done') {
      try {
        const { data: signedUrlData } = await supabase.storage
          .from('uploads')
          .createSignedUrl(output.markdown_path, 3600); // 1 hour expiry

        if (signedUrlData?.signedUrl) {
          downloadUrl = signedUrlData.signedUrl;
        }
      } catch (error) {
        console.error('Download URL generation error:', error);
      }
    }

    const response: GetUploadResponseSchema = {
      upload: {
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
      },
      output: output ? {
        id: output.id,
        upload_id: output.upload_id,
        markdown_path: output.markdown_path,
        card_count: output.card_count,
        glossary_json: output.glossary_json || {},
        dedupe_stats: output.dedupe_stats || {},
        created_at: output.created_at,
      } : undefined,
      events: (events || []).map(event => ({
        id: event.id,
        upload_id: event.upload_id,
        phase: event.phase,
        message: event.message,
        metadata: event.metadata || {},
        ts: event.ts,
      })),
      download_url: downloadUrl,
    };

    return NextResponse.json(response);

  } catch (error) {
    console.error('Get upload error:', error);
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