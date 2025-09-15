'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useState } from 'react';

// Test page for development without authentication
export default function TestPage() {
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const testHealthCheck = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/health');
      const data = await response.json();
      setResult({ type: 'health', data });
    } catch (error) {
      setResult({ type: 'error', data: { error: error instanceof Error ? error.message : String(error) } });
    } finally {
      setLoading(false);
    }
  };

  const testFeatureFlags = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/flags');
      const data = await response.json();
      setResult({ type: 'flags', data });
    } catch (error) {
      setResult({ type: 'error', data: { error: error instanceof Error ? error.message : String(error) } });
    } finally {
      setLoading(false);
    }
  };

  const testUploadInit = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/uploads/init', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          filename: 'test.pdf',
          content_type: 'application/pdf',
          content_length: 1024
        })
      });
      const data = await response.json();
      setResult({ type: 'upload_init', data });
    } catch (error) {
      setResult({ type: 'error', data: { error: error instanceof Error ? error.message : String(error) } });
    } finally {
      setLoading(false);
    }
  };

  const testAuth = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/test-auth');
      const data = await response.json();
      setResult({ type: 'auth_test', data });
    } catch (error) {
      setResult({ type: 'error', data: { error: error instanceof Error ? error.message : String(error) } });
    } finally {
      setLoading(false);
    }
  };

  const testMockUpload = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/dev/upload-mock', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          filename: 'test-document.pdf',
          content_type: 'application/pdf',
          content_length: 1024000
        })
      });
      const data = await response.json();
      
      // If upload was successful, try to fetch the mock file content
      if (data.upload_url || data.file_url) {
        try {
          const fileUrl = data.upload_url || data.file_url;
          const fileResponse = await fetch(fileUrl);
          const fileContent = await fileResponse.text();
          data.file_content = fileContent;
          data.file_accessible = true;
        } catch (fetchError) {
          data.file_accessible = false;
          data.file_fetch_error = fetchError instanceof Error ? fetchError.message : String(fetchError);
        }
      }
      
      setResult({ type: 'mock_upload', data });
    } catch (error) {
      setResult({ type: 'error', data: { error: error instanceof Error ? error.message : String(error) } });
    } finally {
      setLoading(false);
    }
  };

  const testDebugCookies = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/debug-cookies');
      const data = await response.json();
      setResult({ type: 'debug_cookies', data });
    } catch (error) {
      setResult({ type: 'error', data: { error: error instanceof Error ? error.message : String(error) } });
    } finally {
      setLoading(false);
    }
  };

  const testSimpleUpload = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/test-upload-simple', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          filename: 'simple-test.pdf',
          content_type: 'application/pdf',
          content_length: 1024
        })
      });
      const data = await response.json();
      setResult({ type: 'simple_upload', data });
    } catch (error) {
      setResult({ type: 'error', data: { error: error instanceof Error ? error.message : String(error) } });
    } finally {
      setLoading(false);
    }
  };

  const testFileUpload = async () => {
    setLoading(true);
    try {
      // Create a test file
      const testContent = 'This is a test file for ShitakeLearn upload testing.';
      const testFile = new File([testContent], 'test-upload.txt', { type: 'text/plain' });
      
      const formData = new FormData();
      formData.append('file', testFile);
      formData.append('filename', 'test-upload.txt');

      const response = await fetch('/api/dev/upload-file', {
        method: 'POST',
        body: formData
      });
      const data = await response.json();
      
      // If upload was successful, try to fetch the file content
      if (data.file_url) {
        try {
          const fileResponse = await fetch(data.file_url);
          const fileContent = await fileResponse.text();
          data.file_content = fileContent;
          data.file_accessible = true;
        } catch (fetchError) {
          data.file_accessible = false;
          data.file_fetch_error = fetchError instanceof Error ? fetchError.message : String(fetchError);
        }
      }
      
      setResult({ type: 'file_upload', data });
    } catch (error) {
      setResult({ type: 'error', data: { error: error instanceof Error ? error.message : String(error) } });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-4">🧪 Development Test Page</h1>
          <p className="text-muted-foreground">
            Test API endpoints and components without full authentication setup.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>API Tests</CardTitle>
              <CardDescription>
                Test various API endpoints to verify functionality
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button onClick={testHealthCheck} disabled={loading} className="w-full">
                Test Health Check
              </Button>
              
              <Button onClick={testFeatureFlags} disabled={loading} className="w-full" variant="outline">
                Test Feature Flags
              </Button>
              
              <Button onClick={testAuth} disabled={loading} className="w-full" variant="outline">
                Test Authentication Status
              </Button>
              
              <Button onClick={testDebugCookies} disabled={loading} className="w-full" variant="outline">
                Debug Cookies & Headers
              </Button>
              
              <Button onClick={testSimpleUpload} disabled={loading} className="w-full" variant="outline">
                Test Simple Upload (minimal logic)
              </Button>
              
              <Button onClick={testFileUpload} disabled={loading} className="w-full" variant="outline">
                Test File Upload (writes to /tmp)
              </Button>
              
              <Button onClick={testMockUpload} disabled={loading} className="w-full" variant="outline">
                Test Mock Upload (no auth required)
              </Button>
              
              <Button onClick={testUploadInit} disabled={loading} className="w-full" variant="outline">
                Test Real Upload Init (will fail without auth)
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Environment Check</CardTitle>
              <CardDescription>
                Verify environment variables are configured
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span>Supabase URL:</span>
                <span className={process.env.NEXT_PUBLIC_SUPABASE_URL ? 'text-green-600' : 'text-red-600'}>
                  {process.env.NEXT_PUBLIC_SUPABASE_URL ? '✅ Set' : '❌ Missing'}
                </span>
              </div>
              
              <div className="flex justify-between">
                <span>Supabase Anon Key:</span>
                <span className={process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ? 'text-green-600' : 'text-red-600'}>
                  {process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ? '✅ Set' : '❌ Missing'}
                </span>
              </div>
              
              <div className="flex justify-between">
                <span>App URL:</span>
                <span className={process.env.NEXT_PUBLIC_APP_URL ? 'text-green-600' : 'text-red-600'}>
                  {process.env.NEXT_PUBLIC_APP_URL || '❌ Missing'}
                </span>
              </div>

              <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded">
                <p className="text-yellow-800 text-xs">
                  <strong>⚠️ Setup Required:</strong><br/>
                  To fix authentication, you need to:
                  <br/>1. Create Supabase project
                  <br/>2. Create Upstash Redis  
                  <br/>3. Update .env.local with real values
                  <br/>4. Run database migrations
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        {result && (
          <Card className="mt-6">
            <CardHeader>
              <CardTitle>Test Result: {result.type}</CardTitle>
            </CardHeader>
            <CardContent>
              <pre className="bg-muted p-4 rounded text-xs overflow-auto">
                {JSON.stringify(result.data, null, 2)}
              </pre>
            </CardContent>
          </Card>
        )}

        <Card className="mt-6">
          <CardHeader>
            <CardTitle>🚀 Quick Setup Commands</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <h4 className="font-semibold mb-2">1. Install Supabase CLI</h4>
              <code className="bg-muted p-2 rounded block text-sm">
                npm install -g supabase
              </code>
            </div>
            
            <div>
              <h4 className="font-semibold mb-2">2. Initialize Local Supabase (Alternative)</h4>
              <code className="bg-muted p-2 rounded block text-sm">
                supabase init<br/>
                supabase start<br/>
                supabase db reset
              </code>
            </div>

            <div>
              <h4 className="font-semibold mb-2">3. Run with Local Services</h4>
              <code className="bg-muted p-2 rounded block text-sm">
                docker-compose -f docker-compose.simple.yml up -d<br/>
                npm run dev
              </code>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
