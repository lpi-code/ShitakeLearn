import { NextRequest, NextResponse } from 'next/server';
import { createRouteHandlerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { Redis } from '@upstash/redis';
import { FeatureFlagSchema } from '@shitake-learn/shared';

// Initialize Redis connection
const redis = new Redis({
  url: process.env.UPSTASH_REDIS_URL!,
  token: process.env.UPSTASH_REDIS_TOKEN!,
});

const setFlagSchema = z.object({
  key: z.string().min(1).max(100),
  value: z.record(z.unknown()),
  description: z.string().optional(),
});

// Get feature flags (public endpoint with caching)
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const key = searchParams.get('key');
    
    // Try cache first
    const cacheKey = key ? `flag:${key}` : 'flags:all';
    const cached = await redis.get(cacheKey);
    
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'Cache-Control': 'public, max-age=30, s-maxage=30',
          'X-Cache': 'HIT',
        },
      });
    }

    // Create Supabase client (no auth required for reading flags)
    const cookieStore = cookies();
    const supabase = createRouteHandlerClient({ 
      cookies: () => cookieStore,
      supabaseKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    });

    let query = supabase
      .from('feature_flags')
      .select('*')
      .eq('is_active', true);

    if (key) {
      query = query.eq('key', key).single();
    }

    const { data, error } = await query;

    if (error) {
      console.error('Feature flags fetch error:', error);
      return NextResponse.json(
        { error: 'Failed to fetch feature flags' },
        { status: 500 }
      );
    }

    // Cache the result for 30 seconds
    await redis.set(cacheKey, data, { ex: 30 });

    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, max-age=30, s-maxage=30',
        'X-Cache': 'MISS',
      },
    });

  } catch (error) {
    console.error('Get flags error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// Set feature flag (admin only)
export async function POST(request: NextRequest) {
  try {
    // Parse request body
    const body = await request.json();
    const validatedData = setFlagSchema.parse(body);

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

    // Check if user is admin
    const { data: userProfile } = await supabase
      .from('users')
      .select('metadata')
      .eq('id', user.id)
      .single();

    const isAdmin = userProfile?.metadata?.role === 'admin' ||
                   user.app_metadata?.role === 'admin';

    if (!isAdmin) {
      return NextResponse.json(
        { error: 'Admin access required' },
        { status: 403 }
      );
    }

    // Upsert feature flag
    const { data, error } = await supabase
      .from('feature_flags')
      .upsert({
        key: validatedData.key,
        value: validatedData.value,
        description: validatedData.description,
        is_active: true,
        updated_at: new Date().toISOString(),
      }, {
        onConflict: 'key'
      })
      .select()
      .single();

    if (error) {
      console.error('Feature flag upsert error:', error);
      return NextResponse.json(
        { error: 'Failed to update feature flag' },
        { status: 500 }
      );
    }

    // Invalidate cache
    await redis.del(`flag:${validatedData.key}`, 'flags:all');

    // Log the change
    await supabase.rpc('log_event', {
      p_upload_id: null,
      p_phase: 'admin',
      p_message: `Feature flag '${validatedData.key}' updated`,
      p_level: 'info',
      p_metadata: {
        admin_user: user.id,
        flag_key: validatedData.key,
        new_value: validatedData.value,
      },
    });

    return NextResponse.json(data);

  } catch (error) {
    console.error('Set flag error:', error);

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

// Delete feature flag (admin only)
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const key = searchParams.get('key');

    if (!key) {
      return NextResponse.json(
        { error: 'Flag key is required' },
        { status: 400 }
      );
    }

    // Create Supabase client
    const cookieStore = cookies();
    const supabase = createRouteHandlerClient({ cookies: () => cookieStore });

    // Get authenticated user and check admin status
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

    // Check if user is admin
    const { data: userProfile } = await supabase
      .from('users')
      .select('metadata')
      .eq('id', user.id)
      .single();

    const isAdmin = userProfile?.metadata?.role === 'admin' ||
                   user.app_metadata?.role === 'admin';

    if (!isAdmin) {
      return NextResponse.json(
        { error: 'Admin access required' },
        { status: 403 }
      );
    }

    // Soft delete by setting is_active to false
    const { error } = await supabase
      .from('feature_flags')
      .update({ is_active: false })
      .eq('key', key);

    if (error) {
      console.error('Feature flag delete error:', error);
      return NextResponse.json(
        { error: 'Failed to delete feature flag' },
        { status: 500 }
      );
    }

    // Invalidate cache
    await redis.del(`flag:${key}`, 'flags:all');

    return NextResponse.json({ success: true });

  } catch (error) {
    console.error('Delete flag error:', error);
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
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}
