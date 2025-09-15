'use client';

import { useState } from 'react';
import { UploadWizard } from '@/components/upload-wizard';
import { ProcessingStatus } from '@/components/processing-status';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useSupabase } from '@/components/providers';
import { AuthForm } from '@/components/auth-form';

export default function HomePage() {
  const { user, loading } = useSupabase();
  const [currentUpload, setCurrentUpload] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
            <p className="mt-2 text-muted-foreground">Loading...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-2xl mx-auto">
          <div className="text-center mb-8">
            <h1 className="text-4xl font-bold mb-4">
              Transform Your Documents into 
              <span className="text-primary"> AI-Powered Flashcards</span>
            </h1>
            <p className="text-xl text-muted-foreground mb-6">
              Upload PDFs, presentations, images, or text files and generate 
              language-learning flashcards automatically using advanced AI.
            </p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
              <div className="flex flex-col items-center p-4 rounded-lg border">
                <span className="text-2xl mb-2">📕</span>
                <span className="text-sm">PDFs</span>
              </div>
              <div className="flex flex-col items-center p-4 rounded-lg border">
                <span className="text-2xl mb-2">📊</span>
                <span className="text-sm">PowerPoint</span>
              </div>
              <div className="flex flex-col items-center p-4 rounded-lg border">
                <span className="text-2xl mb-2">🖼️</span>
                <span className="text-sm">Images</span>
              </div>
              <div className="flex flex-col items-center p-4 rounded-lg border">
                <span className="text-2xl mb-2">📝</span>
                <span className="text-sm">Text Files</span>
              </div>
            </div>
          </div>
          <AuthForm />
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold mb-4">
            Welcome back, {user.email?.split('@')[0]}! 👋
          </h1>
          <p className="text-muted-foreground">
            Upload a document to generate your next set of flashcards.
          </p>
        </div>

        {currentUpload ? (
          <ProcessingStatus 
            uploadId={currentUpload} 
            onComplete={() => setCurrentUpload(null)} 
          />
        ) : (
          <div className="grid gap-8 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <UploadWizard onUploadStart={setCurrentUpload} />
            </div>
            
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">✨ How it works</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-start space-x-3">
                    <div className="w-6 h-6 rounded-full bg-primary text-white text-xs flex items-center justify-center font-bold">
                      1
                    </div>
                    <div>
                      <p className="text-sm font-medium">Upload your file</p>
                      <p className="text-xs text-muted-foreground">
                        PDF, PowerPoint, images, or text
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start space-x-3">
                    <div className="w-6 h-6 rounded-full bg-primary text-white text-xs flex items-center justify-center font-bold">
                      2
                    </div>
                    <div>
                      <p className="text-sm font-medium">AI extraction</p>
                      <p className="text-xs text-muted-foreground">
                        Text and images are processed with OCR
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start space-x-3">
                    <div className="w-6 h-6 rounded-full bg-primary text-white text-xs flex items-center justify-center font-bold">
                      3
                    </div>
                    <div>
                      <p className="text-sm font-medium">Generate flashcards</p>
                      <p className="text-xs text-muted-foreground">
                        Smart AI creates targeted learning cards
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start space-x-3">
                    <div className="w-6 h-6 rounded-full bg-green-500 text-white text-xs flex items-center justify-center font-bold">
                      ✓
                    </div>
                    <div>
                      <p className="text-sm font-medium">Download & study</p>
                      <p className="text-xs text-muted-foreground">
                        Get your Markdown flashcards instantly
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">🌍 Languages</CardTitle>
                  <CardDescription>
                    Generate flashcards for any language pair
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div>🇺🇸 English</div>
                    <div>🇪🇸 Spanish</div>
                    <div>🇫🇷 French</div>
                    <div>🇩🇪 German</div>
                    <div>🇮🇹 Italian</div>
                    <div>🇵🇹 Portuguese</div>
                    <div>🇨🇳 Chinese</div>
                    <div>🇯🇵 Japanese</div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">⚡ Quick Stats</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Processing time</span>
                    <span className="font-medium">~2-5 minutes</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Max file size</span>
                    <span className="font-medium">50MB</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Cards per job</span>
                    <span className="font-medium">50-200</span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}