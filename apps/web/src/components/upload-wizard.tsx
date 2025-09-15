'use client';

import { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { useSupabase } from '@/components/providers';
import { useToast } from '@/components/ui/toaster';
import { formatFileSize, getFileIcon } from '@/lib/utils';
import { Upload, X, FileText, Languages, Brain } from 'lucide-react';
import type { LanguageCode } from '@shitake-learn/shared';

const uploadSchema = z.object({
  lang_src: z.string().min(1, 'Source language is required'),
  lang_tgt: z.string().min(1, 'Target language is required'), 
  subject: z.string().optional(),
});

type UploadForm = z.infer<typeof uploadSchema>;

interface UploadWizardProps {
  // No longer need upload tracking since processing is immediate
}

const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English', flag: '🇺🇸' },
  { code: 'es', name: 'Spanish', flag: '🇪🇸' },
  { code: 'fr', name: 'French', flag: '🇫🇷' },
  { code: 'de', name: 'German', flag: '🇩🇪' },
  { code: 'it', name: 'Italian', flag: '🇮🇹' },
  { code: 'pt', name: 'Portuguese', flag: '🇵🇹' },
  { code: 'zh', name: 'Chinese', flag: '🇨🇳' },
  { code: 'ja', name: 'Japanese', flag: '🇯🇵' },
  { code: 'ko', name: 'Korean', flag: '🇰🇷' },
  { code: 'ar', name: 'Arabic', flag: '🇸🇦' },
  { code: 'ru', name: 'Russian', flag: '🇷🇺' },
] as const;

export function UploadWizard({}: UploadWizardProps) {
  const { supabase, user } = useSupabase();
  const { addToast } = useToast();
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [step, setStep] = useState<'upload' | 'configure' | 'processing'>('upload');
  const [progress, setProgress] = useState(0);
  const [progressMessage, setProgressMessage] = useState('');

  const form = useForm<UploadForm>({
    resolver: zodResolver(uploadSchema),
    defaultValues: {
      lang_src: 'en',
      lang_tgt: 'es',
      subject: '',
    },
  });

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (!file) return;

    // Validate file size (50MB limit)
    if (file.size > 50 * 1024 * 1024) {
      addToast({
        title: 'File too large',
        description: 'Please select a file smaller than 50MB',
        variant: 'destructive',
      });
      return;
    }

    // Validate file type
    const validTypes = [
      'application/pdf',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'image/png',
      'image/jpeg',
      'image/gif',
      'image/bmp',
      'image/tiff',
      'text/plain',
      'text/markdown',
      'application/rtf',
    ];

    if (!validTypes.includes(file.type)) {
      addToast({
        title: 'Unsupported file type',
        description: 'Please select a PDF, PowerPoint, image, or text file',
        variant: 'destructive',
      });
      return;
    }

    setUploadedFile(file);
    setStep('configure');
  }, [addToast]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    multiple: false,
    disabled: isUploading,
  });

  const handleSubmit = async (data: UploadForm) => {
    if (!uploadedFile || !user) {
      addToast({
        title: 'Error',
        description: 'Please select a file and sign in',
        variant: 'destructive',
      });
      return;
    }

    setIsUploading(true);
    setStep('processing');
    setProgress(0);
    setProgressMessage('Starting processing...');
    
    try {
      // Create form data for streaming processing
      const formData = new FormData();
      formData.append('file', uploadedFile);
      formData.append('langSrc', data.lang_src);
      formData.append('langTgt', data.lang_tgt);
      if (data.subject) {
        formData.append('subject', data.subject);
      }

      // Use Server-Sent Events for real-time progress
      const response = await fetch('/api/process-stream', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Processing failed');
      }

      // Process streaming response
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        throw new Error('Unable to read response stream');
      }

      let result: any = null;

      while (true) {
        const { done, value } = await reader.read();
        
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              
              if (data.type === 'progress') {
                setProgress(data.progress);
                setProgressMessage(data.message);
              } else if (data.type === 'complete') {
                result = data;
                setProgress(100);
                setProgressMessage('Processing complete!');
              } else if (data.type === 'error') {
                throw new Error(data.error);
              }
            } catch (parseError) {
              console.warn('Failed to parse SSE data:', parseError);
            }
          }
        }
      }

      if (!result) {
        throw new Error('Processing completed but no result received');
      }

      // Show success message with processing details
      addToast({
        title: 'Processing complete!',
        description: `Generated ${result.cardCount} flashcards in ${Math.round(result.processingTimeMs / 1000)}s${result.fromCache ? ' (from cache)' : ''}`,
      });

      // Trigger download of the markdown file
      const blob = new Blob([result.cardsMarkdown], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `flashcards-${data.lang_src}-${data.lang_tgt}-${Date.now()}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      // Reset form
      setTimeout(() => {
        setUploadedFile(null);
        setStep('upload');
        setProgress(0);
        setProgressMessage('');
        form.reset();
      }, 2000); // Show success state for 2 seconds

    } catch (error) {
      console.error('Processing error:', error);
      setStep('configure'); // Go back to configure step
      setProgress(0);
      setProgressMessage('');
      addToast({
        title: 'Processing failed',
        description: error instanceof Error ? error.message : 'An unknown error occurred',
        variant: 'destructive',
      });
    } finally {
      setIsUploading(false);
    }
  };

  const removeFile = () => {
    setUploadedFile(null);
    setStep('upload');
  };

  if (step === 'upload') {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="w-5 h-5" />
            Upload Your Document
          </CardTitle>
          <CardDescription>
            Drop your file here or click to browse. Supports PDF, PowerPoint, images, and text files.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div
            {...getRootProps()}
            className={`upload-zone ${isDragActive ? 'drag-active' : ''} cursor-pointer`}
          >
            <input {...getInputProps()} />
            <div className="text-center">
              <Upload className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <p className="text-lg font-medium mb-2">
                {isDragActive ? 'Drop your file here' : 'Drag & drop your file here'}
              </p>
              <p className="text-sm text-muted-foreground mb-4">
                or click to browse your files
              </p>
              <div className="flex justify-center space-x-6 text-2xl mb-4">
                <span title="PDF">📕</span>
                <span title="PowerPoint">📊</span>
                <span title="Images">🖼️</span>
                <span title="Text">📝</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Max file size: 50MB
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (step === 'configure') {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Languages className="w-5 h-5" />
            Configure Your Flashcards
          </CardTitle>
          <CardDescription>
            Set your language preferences and subject area
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* File info */}
          <div className="flex items-center space-x-3 p-3 bg-muted rounded-lg">
            <span className="text-xl">{getFileIcon(uploadedFile!.name)}</span>
            <div className="flex-1">
              <p className="font-medium">{uploadedFile!.name}</p>
              <p className="text-sm text-muted-foreground">
                {formatFileSize(uploadedFile!.size)}
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={removeFile}>
              <X className="w-4 h-4" />
            </Button>
          </div>

          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-2">
                  Source Language (content language)
                </label>
                <select
                  {...form.register('lang_src')}
                  className="w-full p-2 border rounded-md bg-background"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.flag} {lang.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">
                  Target Language (learning language)
                </label>
                <select
                  {...form.register('lang_tgt')}
                  className="w-full p-2 border rounded-md bg-background"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.flag} {lang.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">
                Subject Area (optional)
              </label>
              <Input
                {...form.register('subject')}
                placeholder="e.g., Medicine, Business, Technology..."
                className="w-full"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Helps the AI generate more relevant flashcards
              </p>
            </div>

            <div className="flex space-x-3 pt-4">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setStep('upload')}
                disabled={isUploading}
              >
                Back
              </Button>
              <Button 
                type="submit" 
                disabled={isUploading} 
                className="flex-1"
              >
                {isUploading ? (
                  <>
                    <div className="w-4 h-4 mr-2 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    Processing...
                  </>
                ) : (
                  <>
                    <Brain className="w-4 h-4 mr-2" />
                    Generate Flashcards
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    );
  }

  // Processing step
  if (step === 'processing') {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Brain className="w-5 h-5" />
            <span>Processing Your File</span>
          </CardTitle>
          <CardDescription>
            AI is analyzing your content and generating flashcards...
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-start space-x-3">
            <div className="flex-shrink-0">
              {getFileIcon(uploadedFile?.name || '')}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium truncate">{uploadedFile?.name}</p>
              <p className="text-sm text-muted-foreground">
                {uploadedFile ? formatFileSize(uploadedFile.size) : ''}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-sm font-medium">Progress</span>
              <span className="text-sm text-muted-foreground">{Math.round(progress)}%</span>
            </div>
            <Progress value={progress} className="w-full" />
            <p className="text-sm text-muted-foreground flex items-center">
              <div className="w-4 h-4 mr-2 border-2 border-blue-500 border-t-transparent rounded-full animate-spin flex-shrink-0"></div>
              {progressMessage}
            </p>
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-start space-x-3">
              <div className="flex-shrink-0">
                <div className="w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center">
                  <Brain className="w-4 h-4 text-white" />
                </div>
              </div>
              <div className="flex-1">
                <h4 className="font-medium text-blue-900 mb-1">AI Processing</h4>
                <p className="text-sm text-blue-700">
                  Our AI is reading your content, extracting key vocabulary, and creating optimized flashcards for language learning.
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return null;
}
