# 🔌 API Documentation

## Overview

The ShitakeLearn API provides endpoints for document upload, processing status tracking, and flashcard retrieval. All endpoints use JSON for data exchange and require authentication where indicated.

## Base URLs

- **Development**: `http://localhost:3000/api`
- **Production**: `https://your-domain.com/api`

## Authentication

Most endpoints require authentication via Supabase Auth. Include the JWT token in the Authorization header:

```bash
Authorization: Bearer <jwt-token>
```

## Endpoints

### 📤 Upload Management

#### `POST /api/uploads/init`

Initialize a new file upload.

**Authentication**: Required

**Request Body**:
```json
{
  "filename": "document.pdf",
  "content_type": "application/pdf",
  "content_length": 1048576
}
```

**Response**:
```json
{
  "upload_id": "550e8400-e29b-41d4-a716-446655440000",
  "upload_url": "https://signed-upload-url...",
  "expires_at": "2024-01-01T12:00:00Z"
}
```

**Status Codes**:
- `200`: Success
- `400`: Invalid request data
- `401`: Unauthorized
- `429`: Rate limit exceeded

---

#### `POST /api/uploads/complete`

Complete upload and start processing.

**Authentication**: Required

**Request Body**:
```json
{
  "upload_id": "550e8400-e29b-41d4-a716-446655440000",
  "lang_src": "en",
  "lang_tgt": "es",
  "subject": "Medical terminology"
}
```

**Response**:
```json
{
  "success": true,
  "cached": false
}
```

---

#### `GET /api/uploads/{id}`

Get upload status and results.

**Authentication**: Required

**Response**:
```json
{
  "upload": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "user_id": "user-123",
    "status": "done",
    "source_file_path": "user-123/source/upload.pdf",
    "source_mime": "application/pdf",
    "lang_src": "en",
    "lang_tgt": "es",
    "created_at": "2024-01-01T10:00:00Z",
    "updated_at": "2024-01-01T10:05:00Z"
  },
  "output": {
    "id": "output-456",
    "upload_id": "550e8400-e29b-41d4-a716-446655440000",
    "markdown_path": "user-123/output/cards.md",
    "card_count": 25,
    "glossary_json": {...},
    "created_at": "2024-01-01T10:05:00Z"
  },
  "events": [
    {
      "id": "event-789",
      "upload_id": "550e8400-e29b-41d4-a716-446655440000", 
      "phase": "cards",
      "message": "Processing completed successfully",
      "ts": "2024-01-01T10:05:00Z"
    }
  ],
  "download_url": "https://signed-download-url..."
}
```

### 📚 History Management

#### `GET /api/history`

Get user's upload history with pagination.

**Authentication**: Required

**Query Parameters**:
- `page`: Page number (default: 1)
- `limit`: Items per page (default: 20, max: 100)
- `status`: Filter by status (optional)

**Example Request**:
```bash
GET /api/history?page=1&limit=10&status=done
```

**Response**:
```json
{
  "uploads": [
    {
      "id": "upload-123",
      "status": "done",
      "source_file_path": "user/source/doc.pdf",
      "lang_src": "en",
      "lang_tgt": "fr", 
      "created_at": "2024-01-01T10:00:00Z",
      "output": {
        "card_count": 15,
        "markdown_path": "user/output/cards.md"
      }
    }
  ],
  "pagination": {
    "total": 50,
    "page": 1,
    "limit": 10,
    "has_next": true
  }
}
```

### 🏥 System Health

#### `GET /api/health`

Check system health status.

**Authentication**: None

**Response**:
```json
{
  "status": "healthy",
  "timestamp": "2024-01-01T12:00:00Z",
  "services": {
    "database": true,
    "redis": true,
    "python_worker": true,
    "storage": true
  },
  "version": "1.0.0"
}
```

**Status Values**:
- `healthy`: All services operational
- `degraded`: Some services down but core functionality works
- `down`: Critical services unavailable

---

#### `POST /api/health`

Detailed health check with timing information.

**Authentication**: None

**Response**:
```json
{
  "timestamp": "2024-01-01T12:00:00Z",
  "total_duration_ms": 150,
  "checks": [
    {
      "service": "database",
      "status": "pass",
      "duration_ms": 45
    },
    {
      "service": "redis", 
      "status": "pass",
      "duration_ms": 12
    }
  ]
}
```

### 🚩 Feature Flags

#### `GET /api/flags`

Get feature flags configuration.

**Authentication**: None (public flags only)

**Query Parameters**:
- `key`: Specific flag key (optional)

**Response**:
```json
[
  {
    "key": "llm_config",
    "value": {
      "llm_default": "gpt-4o-mini",
      "canary": {
        "gpt-4o": 0.1,
        "claude-3-haiku": 0.05
      }
    },
    "description": "LLM model configuration",
    "updated_at": "2024-01-01T10:00:00Z"
  }
]
```

---

#### `POST /api/flags`

Update feature flag (admin only).

**Authentication**: Required (admin role)

**Request Body**:
```json
{
  "key": "llm_config",
  "value": {
    "llm_default": "gpt-4o-mini",
    "canary": {
      "gpt-4o": 0.15
    }
  },
  "description": "Updated canary percentage"
}
```

## Error Handling

All endpoints return consistent error responses:

```json
{
  "error": "Error message",
  "details": "Additional details if available",
  "timestamp": "2024-01-01T12:00:00Z",
  "request_id": "req-123"
}
```

### Common Error Codes

| Code | Meaning | Description |
|------|---------|-------------|
| `400` | Bad Request | Invalid request data or parameters |
| `401` | Unauthorized | Authentication required or invalid |
| `403` | Forbidden | Insufficient permissions |
| `404` | Not Found | Resource doesn't exist |
| `429` | Too Many Requests | Rate limit exceeded |
| `500` | Internal Server Error | Server-side error |
| `503` | Service Unavailable | Service temporarily down |

## Rate Limiting

Rate limits are applied per user and endpoint:

| Tier | Uploads/Hour | Uploads/Day | API Calls/Min |
|------|--------------|-------------|---------------|
| Free | 10 | 50 | 60 |
| Pro | 100 | 500 | 300 |
| Enterprise | 1000 | 5000 | 1000 |

Rate limit headers are included in responses:
```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1640995200
```

## Webhooks

Configure webhooks to receive processing status updates:

```json
{
  "url": "https://your-app.com/webhook",
  "events": ["upload.completed", "upload.failed"],
  "secret": "webhook-secret"
}
```

**Webhook Payload**:
```json
{
  "event": "upload.completed",
  "upload_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "done",
  "timestamp": "2024-01-01T10:05:00Z",
  "data": {
    "card_count": 25,
    "processing_time_ms": 45000,
    "model_used": "gpt-4o-mini"
  }
}
```

## SDK Examples

### JavaScript/TypeScript
```typescript
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// Upload file
async function uploadDocument(file: File, langSrc: string, langTgt: string) {
  // 1. Initialize upload
  const initResponse = await fetch('/api/uploads/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename: file.name,
      content_type: file.type,
      content_length: file.size
    })
  });
  
  const { upload_id, upload_url } = await initResponse.json();
  
  // 2. Upload file
  await fetch(upload_url, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': file.type }
  });
  
  // 3. Complete upload
  await fetch('/api/uploads/complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      upload_id,
      lang_src: langSrc,
      lang_tgt: langTgt
    })
  });
  
  return upload_id;
}

// Poll for status
async function pollStatus(uploadId: string) {
  const response = await fetch(`/api/uploads/${uploadId}`);
  const data = await response.json();
  
  if (data.upload.status === 'done') {
    // Download flashcards
    const blob = await fetch(data.download_url).then(r => r.blob());
    // Handle download...
  }
  
  return data;
}
```

### Python
```python
import httpx
import asyncio

class ShitakeLearnClient:
    def __init__(self, base_url: str, api_key: str):
        self.base_url = base_url
        self.headers = {"Authorization": f"Bearer {api_key}"}
    
    async def upload_document(self, file_path: str, lang_src: str, lang_tgt: str):
        async with httpx.AsyncClient() as client:
            # Initialize upload
            with open(file_path, 'rb') as f:
                file_stats = os.stat(file_path)
                
            init_response = await client.post(
                f"{self.base_url}/uploads/init",
                json={
                    "filename": os.path.basename(file_path),
                    "content_type": "application/pdf",  # Detect from file
                    "content_length": file_stats.st_size
                },
                headers=self.headers
            )
            
            init_data = init_response.json()
            
            # Upload file
            with open(file_path, 'rb') as f:
                await client.put(
                    init_data["upload_url"],
                    content=f.read(),
                    headers={"Content-Type": "application/pdf"}
                )
            
            # Complete upload
            await client.post(
                f"{self.base_url}/uploads/complete",
                json={
                    "upload_id": init_data["upload_id"],
                    "lang_src": lang_src,
                    "lang_tgt": lang_tgt
                },
                headers=self.headers
            )
            
            return init_data["upload_id"]
    
    async def get_status(self, upload_id: str):
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.base_url}/uploads/{upload_id}",
                headers=self.headers
            )
            return response.json()

# Usage
client = ShitakeLearnClient("https://your-api.com/api", "your-jwt-token")
upload_id = await client.upload_document("document.pdf", "en", "es")
status = await client.get_status(upload_id)
```

### cURL Examples
```bash
# Initialize upload
curl -X POST https://your-api.com/api/uploads/init \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "filename": "document.pdf",
    "content_type": "application/pdf", 
    "content_length": 1048576
  }'

# Upload file (use returned upload_url)
curl -X PUT "$UPLOAD_URL" \
  -H "Content-Type: application/pdf" \
  --data-binary @document.pdf

# Complete upload
curl -X POST https://your-api.com/api/uploads/complete \
  -H "Authorization: Bearer $JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "upload_id": "550e8400-e29b-41d4-a716-446655440000",
    "lang_src": "en",
    "lang_tgt": "es"
  }'

# Check status
curl https://your-api.com/api/uploads/550e8400-e29b-41d4-a716-446655440000 \
  -H "Authorization: Bearer $JWT_TOKEN"

# Get history
curl "https://your-api.com/api/history?page=1&limit=10" \
  -H "Authorization: Bearer $JWT_TOKEN"
```

## Processing Status Flow

```mermaid
stateDiagram-v2
    [*] --> uploaded: File uploaded
    uploaded --> queued: Processing queued
    queued --> extracting: Text extraction started
    
    extracting --> ocr_local: Local OCR
    extracting --> chunking: Direct text processing
    
    ocr_local --> ocr_paddle: Fallback OCR
    ocr_local --> ocr_cloud: Cloud OCR fallback
    ocr_paddle --> chunking: OCR completed
    ocr_cloud --> chunking: OCR completed
    
    chunking --> llm_pass1: Generating glossary
    llm_pass1 --> llm_pass2: Generating flashcards
    llm_pass2 --> dedup: Removing duplicates
    dedup --> done: Processing complete
    
    extracting --> error: Extraction failed
    llm_pass1 --> error: LLM error
    llm_pass2 --> error: LLM error
    
    error --> [*]: Manual intervention required
    done --> [*]: Ready for download
```

## Response Schemas

### Upload Object
```typescript
interface Upload {
  id: string;
  user_id: string;
  status: 'uploaded' | 'queued' | 'extracting' | 'ocr_local' | 
          'ocr_paddle' | 'ocr_cloud' | 'chunking' | 'llm_pass1' | 
          'llm_pass2' | 'dedup' | 'done' | 'error';
  source_file_path: string;
  source_mime: string;
  content_hash?: string;
  meta: Record<string, unknown>;
  lang_src: LanguageCode;
  lang_tgt: LanguageCode;
  stats: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}
```

### Output Object
```typescript
interface Output {
  id: string;
  upload_id: string;
  markdown_path: string;
  card_count: number;
  glossary_json: Record<string, unknown>;
  dedupe_stats: Record<string, unknown>;
  created_at: string;
}
```

### Event Object
```typescript
interface Event {
  id: string;
  upload_id: string;
  phase: 'ingest' | 'extract' | 'cards' | 'error';
  message: string;
  metadata: Record<string, unknown>;
  ts: string;
}
```

## Error Handling Best Practices

### Retry Logic
```typescript
async function apiCallWithRetry<T>(
  apiCall: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 1000
): Promise<T> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await apiCall();
    } catch (error) {
      if (attempt === maxRetries) throw error;
      
      // Exponential backoff
      const delay = baseDelay * Math.pow(2, attempt - 1);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  throw new Error('Max retries exceeded');
}
```

### Status Polling
```typescript
async function pollUntilComplete(uploadId: string): Promise<Upload> {
  const maxAttempts = 60; // 5 minutes max
  const pollInterval = 5000; // 5 seconds
  
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const response = await fetch(`/api/uploads/${uploadId}`);
    const data = await response.json();
    
    if (data.upload.status === 'done') {
      return data;
    }
    
    if (data.upload.status === 'error') {
      throw new Error(`Processing failed: ${data.upload.error_message}`);
    }
    
    await new Promise(resolve => setTimeout(resolve, pollInterval));
  }
  
  throw new Error('Processing timeout');
}
```

## Testing

### API Testing with Jest
```typescript
import { createClient } from '@supabase/supabase-js';

describe('Upload API', () => {
  let supabase: SupabaseClient;
  let authToken: string;
  
  beforeAll(async () => {
    supabase = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_ANON_KEY!
    );
    
    // Sign in test user
    const { data } = await supabase.auth.signInWithPassword({
      email: 'test@example.com',
      password: 'testpassword123'
    });
    
    authToken = data.session!.access_token;
  });
  
  test('should initialize upload', async () => {
    const response = await fetch('/api/uploads/init', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        filename: 'test.pdf',
        content_type: 'application/pdf',
        content_length: 1024
      })
    });
    
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.upload_id).toBeDefined();
    expect(data.upload_url).toBeDefined();
  });
});
```

### Load Testing
```bash
# Install k6
curl https://github.com/grafana/k6/releases/download/v0.47.0/k6-v0.47.0-linux-amd64.tar.gz -L | tar xvz --strip-components 1

# Run load test
k6 run scripts/load-test.js
```

```javascript
// scripts/load-test.js
import http from 'k6/http';
import { check } from 'k6';

export let options = {
  vus: 10, // 10 virtual users
  duration: '30s',
};

export default function() {
  let response = http.get('https://your-api.com/api/health');
  
  check(response, {
    'status is 200': (r) => r.status === 200,
    'response time < 500ms': (r) => r.timings.duration < 500,
  });
}
```

## OpenAPI Specification

The complete OpenAPI 3.0 specification is available at `/api/docs` when running the development server.

```yaml
openapi: 3.0.0
info:
  title: ShitakeLearn API
  version: 1.0.0
  description: AI-powered flashcard generation API
  
servers:
  - url: https://your-api.com/api
    description: Production server
  - url: http://localhost:3000/api
    description: Development server

paths:
  /uploads/init:
    post:
      summary: Initialize file upload
      security:
        - BearerAuth: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/CreateUploadRequest'
      responses:
        '200':
          description: Upload initialized successfully
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/CreateUploadResponse'
```

---

**For more detailed API documentation, see the [OpenAPI specification](api-spec.yaml) or visit `/api/docs` in development mode.**
