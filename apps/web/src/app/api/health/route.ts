import { NextRequest, NextResponse } from 'next/server';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { Redis } from '@upstash/redis';
import { HealthResponseSchema } from '@shitake-learn/shared';

// Initialize Redis connection
const redis = new Redis({
  url: process.env.UPSTASH_REDIS_URL!,
  token: process.env.UPSTASH_REDIS_TOKEN!,
});

export async function GET(request: NextRequest) {
  const startTime = Date.now();
  const timestamp = new Date().toISOString();
  
  const healthChecks = {
    database: false,
    redis: false,
    python_worker: false,
    storage: false,
  };

  let overallStatus: 'healthy' | 'degraded' | 'down' = 'healthy';
  let degradedCount = 0;
  let downCount = 0;

  try {
    // Check database connection
    try {
      const cookieStore = cookies();
      const supabase = createRouteHandlerClient({ 
        cookies: () => cookieStore,
        supabaseKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      });

      const { data, error } = await supabase
        .from('feature_flags')
        .select('key')
        .limit(1);
      
      if (!error) {
        healthChecks.database = true;
      } else {
        console.error('Database health check failed:', error);
      }
    } catch (error) {
      console.error('Database health check error:', error);
    }

    // Check Redis connection
    try {
      await redis.ping();
      healthChecks.redis = true;
    } catch (error) {
      console.error('Redis health check error:', error);
    }

    // Check Supabase Storage
    try {
      const cookieStore = cookies();
      const supabase = createRouteHandlerClient({ 
        cookies: () => cookieStore,
        supabaseKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      });

      const { data, error } = await supabase.storage
        .from('uploads')
        .list('', { limit: 1 });
      
      if (!error) {
        healthChecks.storage = true;
      } else {
        console.error('Storage health check failed:', error);
      }
    } catch (error) {
      console.error('Storage health check error:', error);
    }

    // Check Python worker (if available)
    try {
      const pythonWorkerUrl = process.env.PYTHON_WORKER_URL;
      if (pythonWorkerUrl) {
        const response = await fetch(`${pythonWorkerUrl}/health`, {
          method: 'GET',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(5000), // 5 second timeout
        });
        
        if (response.ok) {
          healthChecks.python_worker = true;
        }
      } else {
        // If no Python worker URL is configured, assume it's healthy
        // (for serverless deployments where worker is embedded)
        healthChecks.python_worker = true;
      }
    } catch (error) {
      console.error('Python worker health check error:', error);
    }

    // Calculate overall status
    Object.values(healthChecks).forEach(isHealthy => {
      if (!isHealthy) {
        downCount++;
      }
    });

    if (downCount === 0) {
      overallStatus = 'healthy';
    } else if (downCount <= 2) {
      overallStatus = 'degraded';
    } else {
      overallStatus = 'down';
    }

    const response: HealthResponseSchema = {
      status: overallStatus,
      timestamp,
      services: healthChecks,
      version: process.env.NEXT_PUBLIC_APP_VERSION || '1.0.0',
    };

    // Set appropriate HTTP status code
    const httpStatus = overallStatus === 'healthy' ? 200 : 
                      overallStatus === 'degraded' ? 200 : 503;

    return NextResponse.json(response, { 
      status: httpStatus,
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'X-Health-Check-Duration': `${Date.now() - startTime}ms`,
      },
    });

  } catch (error) {
    console.error('Health check error:', error);

    const errorResponse: HealthResponseSchema = {
      status: 'down',
      timestamp,
      services: healthChecks,
      version: process.env.NEXT_PUBLIC_APP_VERSION || '1.0.0',
    };

    return NextResponse.json(errorResponse, { 
      status: 503,
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'X-Health-Check-Duration': `${Date.now() - startTime}ms`,
      },
    });
  }
}

// Detailed health check for internal monitoring
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const checks = [];
  
  try {
    // Detailed database check
    const dbStart = Date.now();
    try {
      const cookieStore = cookies();
      const supabase = createRouteHandlerClient({ 
        cookies: () => cookieStore,
        supabaseKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      });

      // Test a simple query
      const { data, error } = await supabase
        .from('uploads')
        .select('count')
        .limit(1);
      
      checks.push({
        service: 'database',
        status: error ? 'fail' : 'pass',
        duration_ms: Date.now() - dbStart,
        error: error?.message,
      });
    } catch (error) {
      checks.push({
        service: 'database',
        status: 'fail',
        duration_ms: Date.now() - dbStart,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }

    // Detailed Redis check
    const redisStart = Date.now();
    try {
      await redis.ping();
      
      // Test set/get operation
      await redis.set('health_check', 'ok', { ex: 60 });
      const result = await redis.get('health_check');
      
      checks.push({
        service: 'redis',
        status: result === 'ok' ? 'pass' : 'fail',
        duration_ms: Date.now() - redisStart,
      });
    } catch (error) {
      checks.push({
        service: 'redis',
        status: 'fail',
        duration_ms: Date.now() - redisStart,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }

    // Queue health check
    const queueStart = Date.now();
    try {
      const queueStats = await redis.llen('bull:jobs:ingest:waiting');
      checks.push({
        service: 'queue',
        status: 'pass',
        duration_ms: Date.now() - queueStart,
        metadata: { waiting_jobs: queueStats },
      });
    } catch (error) {
      checks.push({
        service: 'queue',
        status: 'fail',
        duration_ms: Date.now() - queueStart,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }

    return NextResponse.json({
      timestamp: new Date().toISOString(),
      total_duration_ms: Date.now() - startTime,
      checks,
    });

  } catch (error) {
    console.error('Detailed health check error:', error);
    return NextResponse.json({
      error: 'Health check failed',
      timestamp: new Date().toISOString(),
      total_duration_ms: Date.now() - startTime,
      checks,
    }, { status: 500 });
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}
