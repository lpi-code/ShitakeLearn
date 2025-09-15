'use client';

import { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
  onUploadStart: (uploadId: string) => void;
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

export function UploadWizard({ onUploadStart }: UploadWizardProps) {
  const { supabase, user } = useSupabase();
  const { addToast } = useToast();
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [step, setStep] = useState<'upload' | 'configure' | 'processing'>('upload');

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
    
    try {
      // Step 1: Initialize upload
      const initResponse = await fetch('/api/uploads/init', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          filename: uploadedFile.name,
          content_type: uploadedFile.type,
          content_length: uploadedFile.size,
        }),
      });

      if (!initResponse.ok) {
        throw new Error('Failed to initialize upload');
      }

      const { upload_id, upload_url } = await initResponse.json();

      // Step 2: Upload file to Supabase Storage
      const uploadResponse = await fetch(upload_url, {
        method: 'PUT',
        body: uploadedFile,
        headers: {
          'Content-Type': uploadedFile.type,
        },
      });

      if (!uploadResponse.ok) {
        throw new Error('Failed to upload file');
      }

      // Step 3: Complete upload and start processing
      const completeResponse = await fetch('/api/uploads/complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          upload_id,
          lang_src: data.lang_src as LanguageCode,
          lang_tgt: data.lang_tgt as LanguageCode,
          subject: data.subject || undefined,
        }),
      });

      if (!completeResponse.ok) {
        throw new Error('Failed to start processing');
      }

      addToast({
        title: 'Upload successful!',
        description: 'Your file is now being processed.',
      });

      onUploadStart(upload_id);
      
      // Reset form
      setUploadedFile(null);
      setStep('upload');
      form.reset();

    } catch (error) {
      console.error('Upload error:', error);
      addToast({
        title: 'Upload failed',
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

  return null;
}
