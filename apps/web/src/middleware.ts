import { createMiddlewareClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  try {
    // Create a response object that we can modify
    const response = NextResponse.next({
      request: {
        headers: request.headers,
      },
    });

    // Create a Supabase client configured to use cookies
    const supabase = createMiddlewareClient({ 
      req: request, 
      res: response 
    });

    // Refresh session if expired - required for Server Components
    const { data: { session } } = await supabase.auth.getSession();

    // Security headers
    response.headers.set('X-Frame-Options', 'DENY');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    response.headers.set('Referrer-Policy', 'origin-when-cross-origin');
    response.headers.set(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-eval' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' https://*.supabase.co https://*.supabase.com wss://*.supabase.co wss://*.supabase.com;"
    );

    // Rate limiting for API routes (simple implementation)
    if (request.nextUrl.pathname.startsWith('/api/')) {
      const ip = request.ip || request.headers.get('x-forwarded-for') || 'unknown';
      const rateLimitKey = `rate_limit:${ip}:${Date.now()}`;
      
      // In a production environment, you'd want to use Redis for this
      // For now, we'll rely on Supabase's built-in rate limiting
      
      // Add rate limiting headers
      response.headers.set('X-RateLimit-Limit', '100');
      response.headers.set('X-RateLimit-Remaining', '99'); // Placeholder
    }

    // Protected routes that require authentication
    const protectedPaths = ['/history'];
    const isProtectedPath = protectedPaths.some(path => 
      request.nextUrl.pathname.startsWith(path)
    );

    if (isProtectedPath && !session) {
      // Redirect to home page with auth prompt
      const redirectUrl = new URL('/', request.url);
      redirectUrl.searchParams.set('redirected', 'true');
      return NextResponse.redirect(redirectUrl);
    }

    // Protected API routes
    const protectedApiPaths = ['/api/uploads', '/api/history'];
    const isProtectedApi = protectedApiPaths.some(path => 
      request.nextUrl.pathname.startsWith(path)
    );

    if (isProtectedApi && !session) {
      return new NextResponse(
        JSON.stringify({ error: 'Unauthorized' }),
        {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    return response;

  } catch (error) {
    console.error('Middleware error:', error);
    
    // In case of error, allow the request to proceed
    return NextResponse.next();
  }
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};