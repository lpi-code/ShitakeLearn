import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  try {
    const cookies = request.cookies.getAll();
    const headers = Object.fromEntries(request.headers.entries());
    
    return NextResponse.json({
      cookies: cookies.map(cookie => ({
        name: cookie.name,
        value: cookie.value ? 'present' : 'missing',
        hasValue: !!cookie.value
      })),
      headers: {
        cookie: headers.cookie || 'missing',
        authorization: headers.authorization || 'missing',
        'user-agent': headers['user-agent'] || 'missing'
      },
      url: request.url,
      method: request.method
    });

  } catch (error) {
    return NextResponse.json({
      error: 'Failed to debug cookies',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}
