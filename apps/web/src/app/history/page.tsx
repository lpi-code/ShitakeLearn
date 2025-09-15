'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSupabase } from '@/components/providers';
import { useToast } from '@/components/ui/toaster';
import { AuthForm } from '@/components/auth-form';
import { 
  formatDate, 
  formatFileSize, 
  getFileIcon, 
  getStatusText, 
  getStatusColor,
  truncateText 
} from '@/lib/utils';
import { 
  Search, 
  Download, 
  RefreshCw, 
  Filter,
  ChevronLeft,
  ChevronRight,
  FileText,
  Clock,
  Languages,
  TrendingUp,
  AlertCircle
} from 'lucide-react';
import type { HistoryResponse, Upload } from '@shitake-learn/shared';

interface HistoryState {
  uploads: Upload[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    has_next: boolean;
  };
}

export default function HistoryPage() {
  const { user, loading: authLoading } = useSupabase();
  const { addToast } = useToast();
  const [history, setHistory] = useState<HistoryState | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);

  const fetchHistory = async (page: number = 1, status?: string) => {
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '20',
      });

      if (status && status !== 'all') {
        params.append('status', status);
      }

      const response = await fetch(`/api/history?${params}`);
      if (!response.ok) {
        throw new Error('Failed to fetch history');
      }

      const data: HistoryResponse = await response.json();
      setHistory({
        uploads: data.uploads,
        pagination: data.pagination,
      });

    } catch (error) {
      console.error('Fetch history error:', error);
      addToast({
        title: 'Failed to load history',
        description: 'There was an error loading your upload history',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchHistory(currentPage, statusFilter);
    }
  }, [user, currentPage, statusFilter]);

  const handleDownload = async (upload: Upload) => {
    if (!upload.output) return;

    try {
      const response = await fetch(`/api/uploads/${upload.id}`);
      const data = await response.json();
      
      if (data.download_url) {
        const downloadResponse = await fetch(data.download_url);
        const blob = await downloadResponse.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `flashcards-${upload.id}.md`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      }
    } catch (error) {
      addToast({
        title: 'Download failed',
        description: 'There was an error downloading your flashcards',
        variant: 'destructive',
      });
    }
  };

  const getStats = () => {
    if (!history) return null;
    
    const totalCards = history.uploads
      .filter(u => u.output)
      .reduce((sum, u) => sum + (u.output?.card_count || 0), 0);
    
    const completedUploads = history.uploads.filter(u => u.status === 'done').length;
    const totalUploads = history.uploads.length;
    
    return {
      totalUploads: history.pagination.total,
      completedUploads,
      totalCards,
      successRate: totalUploads > 0 ? Math.round((completedUploads / totalUploads) * 100) : 0,
    };
  };

  if (authLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-center min-h-[400px]">
          <RefreshCw className="w-6 h-6 animate-spin mr-2" />
          <span>Loading...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-2xl mx-auto">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold mb-4">Your Upload History</h1>
            <p className="text-muted-foreground mb-6">
              Sign in to view your previous uploads and download your flashcards.
            </p>
          </div>
          <AuthForm />
        </div>
      </div>
    );
  }

  const stats = getStats();

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="max-w-6xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-4">Upload History</h1>
          <p className="text-muted-foreground">
            Track your document processing and download your flashcards.
          </p>
        </div>

        {/* Stats overview */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center space-x-2">
                  <FileText className="w-4 h-4 text-blue-500" />
                  <div>
                    <p className="text-2xl font-bold">{stats.totalUploads}</p>
                    <p className="text-xs text-muted-foreground">Total Uploads</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center space-x-2">
                  <Languages className="w-4 h-4 text-green-500" />
                  <div>
                    <p className="text-2xl font-bold">{stats.totalCards}</p>
                    <p className="text-xs text-muted-foreground">Cards Generated</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center space-x-2">
                  <TrendingUp className="w-4 h-4 text-purple-500" />
                  <div>
                    <p className="text-2xl font-bold">{stats.successRate}%</p>
                    <p className="text-xs text-muted-foreground">Success Rate</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center space-x-2">
                  <Clock className="w-4 h-4 text-orange-500" />
                  <div>
                    <p className="text-2xl font-bold">{stats.completedUploads}</p>
                    <p className="text-xs text-muted-foreground">Completed</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Filters */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Filter className="w-4 h-4" />
              Filters
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col md:flex-row gap-4">
              <div className="flex-1">
                <Input
                  placeholder="Search by filename..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 border rounded-md bg-background min-w-[150px]"
              >
                <option value="all">All Status</option>
                <option value="done">Completed</option>
                <option value="error">Failed</option>
                <option value="queued">Processing</option>
              </select>
              <Button
                onClick={() => fetchHistory(1, statusFilter)}
                disabled={loading}
                variant="outline"
              >
                <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Upload list */}
        <div className="space-y-4">
          {loading ? (
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-center">
                  <RefreshCw className="w-6 h-6 animate-spin mr-2" />
                  <span>Loading history...</span>
                </div>
              </CardContent>
            </Card>
          ) : !history?.uploads.length ? (
            <Card>
              <CardContent className="p-12 text-center">
                <FileText className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                <h3 className="text-lg font-semibold mb-2">No uploads found</h3>
                <p className="text-muted-foreground mb-4">
                  {statusFilter !== 'all' 
                    ? `No uploads found with status "${statusFilter}"`
                    : "You haven't uploaded any documents yet"
                  }
                </p>
                <Button asChild>
                  <a href="/">Upload Your First Document</a>
                </Button>
              </CardContent>
            </Card>
          ) : (
            history.uploads
              .filter(upload => {
                if (!searchQuery) return true;
                const filename = upload.meta.filename as string || '';
                return filename.toLowerCase().includes(searchQuery.toLowerCase());
              })
              .map((upload) => (
                <Card key={upload.id} className="hover:shadow-md transition-shadow">
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between">
                      <div className="flex items-start space-x-4 flex-1">
                        <div className="text-2xl flex-shrink-0">
                          {getFileIcon(upload.meta.filename as string || '')}
                        </div>
                        
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center space-x-3 mb-2">
                            <h3 className="font-semibold truncate">
                              {truncateText(upload.meta.filename as string || 'Unknown file', 50)}
                            </h3>
                            <div className={`status-badge ${getStatusColor(upload.status)}`}>
                              {getStatusText(upload.status)}
                            </div>
                          </div>
                          
                          <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground mb-2">
                            <span>{formatDate(upload.created_at)}</span>
                            <span>{formatFileSize(upload.meta.size as number || 0)}</span>
                            <span>
                              {upload.lang_src?.toUpperCase()} → {upload.lang_tgt?.toUpperCase()}
                            </span>
                            {upload.output?.card_count && (
                              <span className="text-primary font-medium">
                                {upload.output.card_count} cards
                              </span>
                            )}
                          </div>

                          {upload.error_message && (
                            <div className="flex items-center space-x-2 text-sm text-red-600 bg-red-50 p-2 rounded">
                              <AlertCircle className="w-4 h-4 flex-shrink-0" />
                              <span>{truncateText(upload.error_message, 100)}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center space-x-2 ml-4">
                        {upload.status === 'done' && upload.output && (
                          <Button
                            onClick={() => handleDownload(upload)}
                            size="sm"
                            variant="outline"
                          >
                            <Download className="w-4 h-4 mr-1" />
                            Download
                          </Button>
                        )}
                        
                        <Button
                          size="sm"
                          variant="ghost"
                          asChild
                        >
                          <a href={`/?upload=${upload.id}`}>
                            View Details
                          </a>
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
          )}
        </div>

        {/* Pagination */}
        {history && history.pagination.total > history.pagination.limit && (
          <Card className="mt-6">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="text-sm text-muted-foreground">
                  Showing {((currentPage - 1) * history.pagination.limit) + 1} to{' '}
                  {Math.min(currentPage * history.pagination.limit, history.pagination.total)} of{' '}
                  {history.pagination.total} uploads
                </div>
                
                <div className="flex items-center space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                    disabled={currentPage <= 1}
                  >
                    <ChevronLeft className="w-4 h-4 mr-1" />
                    Previous
                  </Button>
                  
                  <span className="text-sm px-3 py-1 bg-muted rounded">
                    {currentPage}
                  </span>
                  
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(prev => prev + 1)}
                    disabled={!history.pagination.has_next}
                  >
                    Next
                    <ChevronRight className="w-4 h-4 ml-1" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
