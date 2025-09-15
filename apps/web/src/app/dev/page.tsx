'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toaster';
import { useState } from 'react';

// Development page that bypasses authentication for testing
export default function DevPage() {
  const { addToast } = useToast();
  const [uploadId, setUploadId] = useState<string>('');
  const [mockProcessing, setMockProcessing] = useState(false);

  const simulateUpload = async () => {
    setMockProcessing(true);
    
    // Generate a mock upload ID
    const mockId = `mock-${Date.now()}`;
    setUploadId(mockId);
    
    addToast({
      title: 'Mock upload started!',
      description: `Processing mock upload: ${mockId}`,
    });

    // Simulate processing steps
    const steps = [
      { status: 'uploaded', delay: 1000 },
      { status: 'extracting', delay: 2000 },
      { status: 'chunking', delay: 1500 },
      { status: 'llm_pass1', delay: 3000 },
      { status: 'llm_pass2', delay: 4000 },
      { status: 'dedup', delay: 1000 },
      { status: 'done', delay: 500 },
    ];

    for (const step of steps) {
      await new Promise(resolve => setTimeout(resolve, step.delay));
      console.log(`Mock processing: ${step.status}`);
    }

    setMockProcessing(false);
    addToast({
      title: 'Mock processing complete!',
      description: 'Generated 25 flashcards successfully.',
    });
  };

  const testToast = () => {
    addToast({
      title: 'Test notification',
      description: 'This is a test toast notification.',
    });
  };

  const testErrorToast = () => {
    addToast({
      title: 'Test error',
      description: 'This is a test error notification.',
      variant: 'destructive',
    });
  };

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-4">🧪 Development Testing</h1>
          <p className="text-muted-foreground">
            Test components and functionality without external dependencies.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {/* UI Component Tests */}
          <Card>
            <CardHeader>
              <CardTitle>UI Component Tests</CardTitle>
              <CardDescription>
                Test UI components and interactions
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button onClick={testToast} className="w-full">
                Test Success Toast
              </Button>
              
              <Button onClick={testErrorToast} variant="destructive" className="w-full">
                Test Error Toast
              </Button>
              
              <Button onClick={simulateUpload} disabled={mockProcessing} className="w-full">
                {mockProcessing ? 'Processing...' : 'Simulate Upload Process'}
              </Button>

              {uploadId && (
                <div className="p-3 bg-muted rounded text-sm">
                  <strong>Mock Upload ID:</strong> {uploadId}
                </div>
              )}
            </CardContent>
          </Card>

          {/* API Tests */}
          <Card>
            <CardHeader>
              <CardTitle>API Tests</CardTitle>
              <CardDescription>
                Test API endpoints (some may require authentication)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button 
                onClick={() => window.open('/api/health', '_blank')} 
                variant="outline" 
                className="w-full"
              >
                Test Health Endpoint
              </Button>
              
              <Button 
                onClick={() => window.open('/api/flags', '_blank')} 
                variant="outline" 
                className="w-full"
              >
                Test Feature Flags
              </Button>
              
              <div className="p-3 bg-yellow-50 border border-yellow-200 rounded text-sm">
                <strong>Note:</strong> Upload endpoints require authentication.
                Set up Supabase to test full functionality.
              </div>
            </CardContent>
          </Card>

          {/* Environment Status */}
          <Card>
            <CardHeader>
              <CardTitle>Environment Status</CardTitle>
              <CardDescription>
                Check configuration status
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span>Supabase URL:</span>
                <span className={process.env.NEXT_PUBLIC_SUPABASE_URL && 
                  process.env.NEXT_PUBLIC_SUPABASE_URL !== 'your-supabase-url' ? 
                  'text-green-600' : 'text-red-600'}>
                  {process.env.NEXT_PUBLIC_SUPABASE_URL && 
                   process.env.NEXT_PUBLIC_SUPABASE_URL !== 'your-supabase-url' ? 
                   '✅ Configured' : '❌ Not configured'}
                </span>
              </div>
              
              <div className="flex justify-between">
                <span>Supabase Anon Key:</span>
                <span className={process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY && 
                  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY !== 'your-supabase-anon-key' ? 
                  'text-green-600' : 'text-red-600'}>
                  {process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY && 
                   process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY !== 'your-supabase-anon-key' ? 
                   '✅ Configured' : '❌ Not configured'}
                </span>
              </div>
              
              <div className="flex justify-between">
                <span>App Environment:</span>
                <span className="text-blue-600">
                  {process.env.NODE_ENV || 'development'}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Setup Instructions */}
          <Card>
            <CardHeader>
              <CardTitle>🚀 Quick Setup</CardTitle>
              <CardDescription>
                Steps to get authentication working
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="space-y-2">
                <p><strong>1. Create Supabase Project:</strong></p>
                <a 
                  href="https://supabase.com/dashboard" 
                  target="_blank"
                  className="text-blue-600 hover:underline block"
                >
                  → supabase.com/dashboard
                </a>
              </div>

              <div className="space-y-2">
                <p><strong>2. Create Upstash Redis:</strong></p>
                <a 
                  href="https://console.upstash.com" 
                  target="_blank"
                  className="text-blue-600 hover:underline block"
                >
                  → console.upstash.com
                </a>
              </div>

              <div className="space-y-2">
                <p><strong>3. Update Environment File:</strong></p>
                <code className="bg-muted p-2 rounded block text-xs">
                  apps/web/.env.local
                </code>
              </div>

              <Button asChild size="sm" className="w-full">
                <a href="https://github.com/your-org/shitake-learn-web/blob/main/docs/authentication-setup.md" target="_blank">
                  📖 Detailed Setup Guide
                </a>
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* Mock Upload Wizard */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>🎭 Mock Upload Wizard</CardTitle>
            <CardDescription>
              Test the upload interface without backend services
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="upload-zone cursor-pointer" onClick={simulateUpload}>
              <div className="text-center">
                <div className="text-4xl mb-4">📄</div>
                <p className="text-lg font-medium mb-2">
                  Click to simulate file upload
                </p>
                <p className="text-sm text-muted-foreground">
                  This will trigger a mock processing workflow
                </p>
              </div>
            </div>
            
            {mockProcessing && (
              <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded">
                <div className="flex items-center space-x-2">
                  <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                  <span className="text-blue-700">Mock processing in progress...</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
