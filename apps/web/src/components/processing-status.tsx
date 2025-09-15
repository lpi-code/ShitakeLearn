'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useSupabase } from '@/components/providers';
import { useToast } from '@/components/ui/toaster';
import { formatDate, formatDuration, getStatusText, getStatusColor, calculateProgress } from '@/lib/utils';
import { 
  FileText, 
  Eye, 
  Download, 
  RefreshCw, 
  CheckCircle, 
  AlertCircle, 
  Clock,
  Brain,
  Languages,
  Sparkles
} from 'lucide-react';
import type { Upload, Output, Event } from '@shitake-learn/shared';

interface ProcessingStatusProps {
  uploadId: string;
  onComplete?: () => void;
}

interface StatusData {
  upload: Upload;
  output?: Output;
  events: Event[];
  download_url?: string;
}

export function ProcessingStatus({ uploadId, onComplete }: ProcessingStatusProps) {
  const { supabase } = useSupabase();
  const { addToast } = useToast();
  const [status, setStatus] = useState<StatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPolling, setIsPolling] = useState(true);
  const [showMarkdown, setShowMarkdown] = useState(false);
  const [markdownContent, setMarkdownContent] = useState('');

  useEffect(() => {
    let pollInterval: NodeJS.Timeout;

    const fetchStatus = async () => {
      try {
        const response = await fetch(`/api/uploads/${uploadId}`);
        if (!response.ok) {
          throw new Error('Failed to fetch status');
        }
        
        const data: StatusData = await response.json();
        setStatus(data);

        // Stop polling if done or error
        if (data.upload.status === 'done' || data.upload.status === 'error') {
          setIsPolling(false);
          if (data.upload.status === 'done' && onComplete) {
            onComplete();
          }
        }

      } catch (error) {
        console.error('Failed to fetch status:', error);
        addToast({
          title: 'Failed to fetch status',
          description: 'There was an error getting the latest status',
          variant: 'destructive',
        });
      } finally {
        setLoading(false);
      }
    };

    // Initial fetch
    fetchStatus();

    // Set up polling if needed
    if (isPolling) {
      pollInterval = setInterval(fetchStatus, 2000);
    }

    return () => {
      if (pollInterval) clearInterval(pollInterval);
    };
  }, [uploadId, isPolling, onComplete, addToast]);

  const handleDownload = async () => {
    if (!status?.download_url) return;

    try {
      const response = await fetch(status.download_url);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = `flashcards-${uploadId}.md`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      addToast({
        title: 'Download started',
        description: 'Your flashcards are being downloaded',
      });
    } catch (error) {
      addToast({
        title: 'Download failed',
        description: 'There was an error downloading your flashcards',
        variant: 'destructive',
      });
    }
  };

  const handlePreview = async () => {
    if (!status?.download_url || showMarkdown) {
      setShowMarkdown(!showMarkdown);
      return;
    }

    try {
      const response = await fetch(status.download_url);
      const content = await response.text();
      setMarkdownContent(content);
      setShowMarkdown(true);
    } catch (error) {
      addToast({
        title: 'Preview failed',
        description: 'There was an error loading the preview',
        variant: 'destructive',
      });
    }
  };

  if (loading || !status) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-center">
            <RefreshCw className="w-6 h-6 animate-spin mr-2" />
            <span>Loading status...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  const progress = calculateProgress(status.upload.status);
  const isComplete = status.upload.status === 'done';
  const isError = status.upload.status === 'error';
  const statusColor = getStatusColor(status.upload.status);

  const getStepStatus = (stepStatus: string) => {
    const currentStep = status!.upload.status;
    const steps = ['uploaded', 'queued', 'extracting', 'chunking', 'llm_pass1', 'llm_pass2', 'dedup', 'done'];
    const currentIndex = steps.indexOf(currentStep);
    const stepIndex = steps.indexOf(stepStatus);
    
    if (stepIndex < currentIndex) return 'completed';
    if (stepIndex === currentIndex) return 'active';
    return 'pending';
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                {isComplete ? (
                  <CheckCircle className="w-5 h-5 text-green-500" />
                ) : isError ? (
                  <AlertCircle className="w-5 h-5 text-red-500" />
                ) : (
                  <RefreshCw className="w-5 h-5 animate-spin text-blue-500" />
                )}
                {isComplete ? 'Processing Complete!' : isError ? 'Processing Failed' : 'Processing Your Document'}
              </CardTitle>
              <CardDescription>
                {status.upload.source_file_path.split('/').pop()} • 
                Uploaded {formatDate(status.upload.created_at)}
              </CardDescription>
            </div>
            <div className={`status-badge ${statusColor}`}>
              {getStatusText(status.upload.status)}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Progress bar */}
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span>Progress</span>
              <span>{progress}%</span>
            </div>
            <Progress value={progress} className="w-full" />
          </div>

          {/* Processing steps */}
          <div className="space-y-3">
            <h4 className="font-medium text-sm">Processing Steps</h4>
            <div className="grid gap-3">
              <div className={`processing-step ${getStepStatus('extracting')}`}>
                <FileText className="w-4 h-4" />
                <div>
                  <p className="text-sm font-medium">Text Extraction</p>
                  <p className="text-xs text-muted-foreground">
                    Extracting text and images from your document
                  </p>
                </div>
              </div>

              <div className={`processing-step ${getStepStatus('llm_pass1')}`}>
                <Languages className="w-4 h-4" />
                <div>
                  <p className="text-sm font-medium">Glossary Generation</p>
                  <p className="text-xs text-muted-foreground">
                    Building bilingual vocabulary list
                  </p>
                </div>
              </div>

              <div className={`processing-step ${getStepStatus('llm_pass2')}`}>
                <Brain className="w-4 h-4" />
                <div>
                  <p className="text-sm font-medium">Flashcard Creation</p>
                  <p className="text-xs text-muted-foreground">
                    Generating Q&A flashcards from content
                  </p>
                </div>
              </div>

              <div className={`processing-step ${getStepStatus('dedup')}`}>
                <Sparkles className="w-4 h-4" />
                <div>
                  <p className="text-sm font-medium">Quality Enhancement</p>
                  <p className="text-xs text-muted-foreground">
                    Removing duplicates and optimizing cards
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Results */}
          {status.output && (
            <div className="bg-muted p-4 rounded-lg">
              <h4 className="font-medium text-sm mb-2">Results</h4>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-muted-foreground">Flashcards:</span>
                  <span className="ml-2 font-medium">{status.output.card_count}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Model:</span>
                  <span className="ml-2 font-medium">{status.output.model_used || 'N/A'}</span>
                </div>
                {status.output.tokens_used && (
                  <div>
                    <span className="text-muted-foreground">Tokens:</span>
                    <span className="ml-2 font-medium">{status.output.tokens_used.toLocaleString()}</span>
                  </div>
                )}
                {status.output.processing_time_ms && (
                  <div>
                    <span className="text-muted-foreground">Time:</span>
                    <span className="ml-2 font-medium">{formatDuration(status.output.processing_time_ms)}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Error message */}
          {isError && status.upload.error_message && (
            <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-lg">
              <p className="font-medium">Error Details:</p>
              <p className="text-sm mt-1">{status.upload.error_message}</p>
            </div>
          )}

          {/* Action buttons */}
          {isComplete && status.download_url && (
            <div className="flex gap-3">
              <Button onClick={handleDownload} className="flex-1">
                <Download className="w-4 h-4 mr-2" />
                Download Flashcards
              </Button>
              <Button variant="outline" onClick={handlePreview}>
                <Eye className="w-4 h-4 mr-2" />
                Preview
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Events log */}
      {status.events.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Processing Log</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 max-h-40 overflow-y-auto scrollbar-thin">
              {status.events
                .sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime())
                .map((event, index) => (
                  <div key={index} className="flex items-start space-x-3 text-sm">
                    <Clock className="w-3 h-3 mt-1 text-muted-foreground flex-shrink-0" />
                    <div className="flex-1">
                      <p className={`${event.level === 'error' ? 'text-red-600' : ''}`}>
                        {event.message}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(event.ts)}
                      </p>
                    </div>
                  </div>
                ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Markdown preview */}
      {showMarkdown && markdownContent && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Flashcard Preview</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="markdown-content max-h-96 overflow-y-auto scrollbar-thin">
              <pre className="whitespace-pre-wrap text-sm font-mono">
                {markdownContent}
              </pre>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
