import { NextRequest, NextResponse } from 'next/server';
import { createRouteHandlerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next') ?? '/';

  if (code) {
    const cookieStore = cookies();
    const supabase = createRouteHandlerClient({ cookies: () => cookieStore });
    
    try {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      
      if (error) {
        console.error('Auth callback error:', error);
        return NextResponse.redirect(`${origin}/auth/auth-error?message=${encodeURIComponent(error.message)}`);
      }

      if (data.user) {
        // Successful authentication
        return NextResponse.redirect(`${origin}${next}`);
      }
    } catch (error) {
      console.error('Auth exchange error:', error);
      return NextResponse.redirect(`${origin}/auth/auth-error?message=Authentication failed`);
    }
  }

  // No code provided or authentication failed
  return NextResponse.redirect(`${origin}/auth/auth-error?message=No authentication code provided`);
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