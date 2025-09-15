# 🚀 Deployment Guide

This guide covers different deployment strategies for ShitakeLearn, from local development to production-scale deployments.

## 📋 Prerequisites

- **Node.js** 18+ and npm
- **Docker** and Docker Compose (for containerized deployments)
- **Git** for version control
- **Cloud accounts** (Supabase, Upstash, Vercel/Railway)

## 🏠 Local Development

### Quick Start
```bash
# Clone and setup
git clone <your-repo-url>
cd shitake-learn-web
chmod +x scripts/simple-setup.sh
./scripts/simple-setup.sh

# Update environment files with your credentials
# Edit: apps/web/.env.local, apps/worker-node/.env, apps/worker-py/.env

# Start development
npm run dev
```

### Manual Setup
```bash
# Install dependencies
npm install

# Build shared package
npm run build --workspace=packages/shared

# Start basic services (Redis + PostgreSQL)
docker-compose -f docker-compose.simple.yml up -d

# Run database migrations (after setting up Supabase)
npm run migrate:up

# Start each service individually
npm run dev --workspace=apps/web           # Port 3000
npm run dev --workspace=apps/worker-node   # Port 8080  
npm run dev --workspace=apps/worker-py     # Port 8000
```

## ☁️ Cloud Deployment

### Option 1: Serverless-First (Recommended)

This is the most cost-effective approach for most use cases.

#### Frontend + API: Vercel
```bash
# Install Vercel CLI
npm i -g vercel

# Deploy web app
cd apps/web
vercel --prod

# Configure environment variables in Vercel dashboard:
# - NEXT_PUBLIC_SUPABASE_URL
# - NEXT_PUBLIC_SUPABASE_ANON_KEY  
# - SUPABASE_SERVICE_ROLE_KEY
# - UPSTASH_REDIS_URL
# - UPSTASH_REDIS_TOKEN
# - OPENAI_API_KEY (optional)
```

#### Workers: Railway
```bash
# Install Railway CLI
npm install -g @railway/cli

# Deploy Node worker
cd apps/worker-node
railway login
railway new
railway up

# Deploy Python worker  
cd ../worker-py
railway new
railway up

# Configure environment variables in Railway dashboard
```

#### Workers: Fly.io (Alternative)
```bash
# Install Fly CLI
curl -L https://fly.io/install.sh | sh

# Deploy Node worker
cd apps/worker-node
fly launch
fly deploy

# Deploy Python worker
cd ../worker-py  
fly launch
fly deploy
```

### Option 2: Container-Based

#### Single Server Deployment
```bash
# Clone on your server
git clone <your-repo-url>
cd shitake-learn-web

# Configure environment
cp .env.example .env.production
# Edit .env.production with your production values

# Deploy with Docker Compose
docker-compose -f docker-compose.prod.yml up -d

# Check health
curl http://localhost:8080/health  # Node worker
curl http://localhost:8000/health  # Python worker
```

#### Kubernetes Deployment
```yaml
# k8s/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: shitake-node-worker
spec:
  replicas: 2
  selector:
    matchLabels:
      app: shitake-node-worker
  template:
    metadata:
      labels:
        app: shitake-node-worker
    spec:
      containers:
      - name: node-worker
        image: shitake-learn-worker-node:latest
        ports:
        - containerPort: 8080
        env:
        - name: SUPABASE_URL
          valueFrom:
            secretKeyRef:
              name: shitake-secrets
              key: supabase-url
        livenessProbe:
          httpGet:
            path: /live
            port: 8080
          initialDelaySeconds: 30
        readinessProbe:
          httpGet:
            path: /ready
            port: 8080
          initialDelaySeconds: 5
---
apiVersion: v1
kind: Service
metadata:
  name: shitake-node-worker-service
spec:
  selector:
    app: shitake-node-worker
  ports:
  - port: 8080
    targetPort: 8080
```

## 🔧 Environment Configuration

### Required Services Setup

#### 1. Supabase Setup
```bash
# 1. Go to https://supabase.com/dashboard
# 2. Create new project
# 3. Get credentials from Settings > API

# Run migrations
export SUPABASE_URL="your-project-url"
export SUPABASE_SERVICE_ROLE_KEY="your-service-key"
npm run migrate:up

# Seed initial data
psql $DATABASE_URL -f supabase/seed.sql
```

#### 2. Upstash Redis Setup
```bash
# 1. Go to https://upstash.com
# 2. Create Redis database
# 3. Get connection details

# Test connection
redis-cli -u $UPSTASH_REDIS_URL ping
```

#### 3. LLM Provider Setup
```bash
# OpenAI
export OPENAI_API_KEY="sk-..."

# Anthropic  
export ANTHROPIC_API_KEY="sk-ant-..."

# Test API access
curl -H "Authorization: Bearer $OPENAI_API_KEY" \
     https://api.openai.com/v1/models
```

### Environment Variables by Service

#### Web App (`apps/web/.env.local`)
```env
# Required
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
UPSTASH_REDIS_URL=rediss://...
UPSTASH_REDIS_TOKEN=...

# Optional
NEXT_PUBLIC_APP_URL=https://your-domain.com
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
PYTHON_WORKER_URL=https://your-python-worker.railway.app
```

#### Node Worker (`apps/worker-node/.env`)
```env
# Required
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...
UPSTASH_REDIS_URL=rediss://...
UPSTASH_REDIS_TOKEN=...

# LLM APIs
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
OLLAMA_ENDPOINT=http://localhost:11434

# Configuration
NODE_ENV=production
LOG_LEVEL=info
HEALTH_PORT=8080
```

#### Python Worker (`apps/worker-py/.env`)
```env
# Required
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...
UPSTASH_REDIS_URL=rediss://...
UPSTASH_REDIS_TOKEN=...

# Configuration
ENVIRONMENT=production
PORT=8000
MAX_CONCURRENT_JOBS=2
LOG_LEVEL=INFO

# OCR Configuration
TESSERACT_CMD=/usr/bin/tesseract
PADDLE_OCR_ENABLED=true

# Cloud OCR Fallback (optional)
AZURE_CV_ENDPOINT=https://...
AZURE_CV_KEY=...
```

## 🔄 CI/CD Pipeline

### GitHub Actions Workflow

The included `.github/workflows/ci.yml` provides:

1. **Linting & Type Checking**
   - TypeScript/ESLint for Node.js code
   - Python Black/Flake8 for Python code

2. **Testing**
   - Unit tests for all services
   - Integration tests with Redis
   - E2E tests with Playwright

3. **Security Scanning**
   - Trivy vulnerability scanning
   - Dependency auditing

4. **Deployment**
   - Staging deployment on `develop` branch
   - Production deployment on `main` branch

### Manual Deployment Steps

#### Staging Deployment
```bash
# Deploy to staging environment
git checkout develop
git push origin develop

# Manually deploy if needed
vercel --prod --scope staging
railway up --environment staging
```

#### Production Deployment
```bash
# Deploy to production
git checkout main
git push origin main

# Verify deployment
curl https://your-domain.com/api/health
curl https://your-node-worker.railway.app/health
curl https://your-python-worker.railway.app/health
```

## 📊 Monitoring Setup

### Health Checks
```bash
# Application health
curl http://localhost:3000/api/health

# Worker health  
curl http://localhost:8080/health    # Node worker
curl http://localhost:8000/health    # Python worker

# Detailed metrics
curl http://localhost:8080/metrics   # Prometheus format
```

### Logging
```bash
# View logs in development
docker-compose -f docker-compose.dev.yml logs -f worker-node
docker-compose -f docker-compose.dev.yml logs -f worker-python

# Production log aggregation
# Configure log drains to your preferred service:
# - Grafana Loki
# - Elasticsearch
# - DataDog
# - New Relic
```

### Alerts Configuration
```yaml
# Example alert rules (Prometheus/AlertManager)
groups:
- name: shitake-learn
  rules:
  - alert: HighErrorRate
    expr: rate(http_requests_total{status=~"5.."}[5m]) > 0.1
    for: 2m
    labels:
      severity: warning
    annotations:
      summary: High error rate detected
      
  - alert: QueueBacklog
    expr: redis_list_length{queue="jobs:extract"} > 100
    for: 5m
    labels:
      severity: critical
    annotations:
      summary: Processing queue is backing up
```

## 🔧 Troubleshooting

### Common Issues

#### 1. Queue Jobs Stuck
```bash
# Check Redis queue status
redis-cli -u $UPSTASH_REDIS_URL llen jobs:extract
redis-cli -u $UPSTASH_REDIS_URL llen jobs:cards

# Clear stuck jobs (development only)
redis-cli -u $UPSTASH_REDIS_URL del jobs:extract
redis-cli -u $UPSTASH_REDIS_URL del jobs:cards
```

#### 2. OCR Not Working
```bash
# Check Tesseract installation
tesseract --version
tesseract --list-langs

# Install language packs
sudo apt-get install tesseract-ocr-fra  # French
sudo apt-get install tesseract-ocr-spa  # Spanish
```

#### 3. LLM API Errors
```bash
# Test API connectivity
curl -H "Authorization: Bearer $OPENAI_API_KEY" \
     https://api.openai.com/v1/models

# Check rate limits
curl -H "Authorization: Bearer $OPENAI_API_KEY" \
     https://api.openai.com/v1/usage
```

#### 4. File Upload Issues
```bash
# Check Supabase storage
curl -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" \
     "$SUPABASE_URL/storage/v1/bucket/uploads"

# Test file upload
curl -X POST -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" \
     -F "file=@test.pdf" \
     "$SUPABASE_URL/storage/v1/object/uploads/test.pdf"
```

## 📈 Performance Optimization

### Database Optimization
```sql
-- Add indexes for common queries
CREATE INDEX CONCURRENTLY idx_uploads_user_status_created 
ON uploads(user_id, status, created_at DESC);

CREATE INDEX CONCURRENTLY idx_events_upload_ts 
ON events(upload_id, ts DESC);

-- Analyze query performance
EXPLAIN ANALYZE SELECT * FROM uploads 
WHERE user_id = $1 AND status = 'done' 
ORDER BY created_at DESC LIMIT 20;
```

### Redis Optimization
```bash
# Configure Redis for optimal performance
redis-cli CONFIG SET maxmemory-policy allkeys-lru
redis-cli CONFIG SET save "900 1 300 10 60 10000"

# Monitor Redis performance
redis-cli INFO memory
redis-cli INFO stats
```

### Application Tuning
```javascript
// Next.js optimization
module.exports = {
  experimental: {
    serverComponentsExternalPackages: ['@supabase/ssr'],
  },
  images: {
    domains: ['supabase.com'],
    formats: ['image/webp', 'image/avif'],
  },
  // Enable output file tracing for smaller Docker images
  output: 'standalone',
}
```

## 🛡️ Security Hardening

### Production Security Checklist

- [ ] **Environment Variables**: No secrets in code/logs
- [ ] **HTTPS**: SSL certificates configured
- [ ] **CORS**: Restricted to your domains
- [ ] **Rate Limiting**: Per-user and per-IP limits
- [ ] **File Validation**: Size and type restrictions
- [ ] **Input Sanitization**: All user inputs validated
- [ ] **Database Security**: RLS policies enabled
- [ ] **API Keys**: Rotated regularly
- [ ] **Monitoring**: Error tracking configured
- [ ] **Backups**: Database backup strategy

### Security Headers
```javascript
// next.config.js security headers
async headers() {
  return [
    {
      source: '/(.*)',
      headers: [
        {
          key: 'X-Frame-Options',
          value: 'DENY',
        },
        {
          key: 'X-Content-Type-Options', 
          value: 'nosniff',
        },
        {
          key: 'Strict-Transport-Security',
          value: 'max-age=31536000; includeSubDomains',
        },
        {
          key: 'Content-Security-Policy',
          value: "default-src 'self'; script-src 'self' 'unsafe-eval'...",
        },
      ],
    },
  ];
}
```

## 💰 Cost Management

### Cost Monitoring
```bash
# Track API usage
curl -H "Authorization: Bearer $OPENAI_API_KEY" \
     "https://api.openai.com/v1/usage?date=2024-01-01"

# Monitor Supabase usage
# Check dashboard: https://supabase.com/dashboard/project/_/settings/billing

# Monitor Upstash usage  
# Check dashboard: https://console.upstash.com
```

### Cost Optimization Settings
```sql
-- Update feature flags for cost control
UPDATE feature_flags SET value = '{
  "llm_default": "gpt-3.5-turbo",
  "canary": {"gpt-4": 0.05},
  "max_tokens": 1000,
  "enable_caching": true
}' WHERE key = 'llm_config';

UPDATE feature_flags SET value = '{
  "max_file_size_mb": 25,
  "max_pages": 50,
  "max_cards_per_job": 100
}' WHERE key = 'processing_limits';
```

## 🔍 Monitoring & Observability

### Health Check Endpoints
```bash
# Application health
curl https://your-app.vercel.app/api/health

# Worker health
curl https://your-node-worker.railway.app/health
curl https://your-python-worker.railway.app/health

# Detailed metrics
curl https://your-node-worker.railway.app/metrics
```

### Log Aggregation
```yaml
# docker-compose.monitoring.yml
version: '3.8'
services:
  loki:
    image: grafana/loki:latest
    ports:
      - "3100:3100"
    volumes:
      - loki_data:/loki

  grafana:
    image: grafana/grafana:latest
    ports:
      - "3000:3000"
    environment:
      GF_SECURITY_ADMIN_PASSWORD: admin
    volumes:
      - grafana_data:/var/lib/grafana
```

### Alerting Setup
```javascript
// Webhook for critical alerts
const webhook = await fetch(process.env.SLACK_WEBHOOK_URL, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    text: `🚨 ShitakeLearn Alert: ${error.message}`,
    attachments: [{
      color: 'danger',
      fields: [{
        title: 'Error Rate',
        value: `${errorRate}%`,
        short: true
      }]
    }]
  })
});
```

## 🚀 Scaling Guide

### Horizontal Scaling

#### Auto-scaling Configuration (Railway)
```toml
# railway.toml
[build]
builder = "dockerfile"

[deploy]
healthcheckPath = "/health"
healthcheckTimeout = 30
restartPolicyType = "on_failure"

[[deploy.environmentVariables]]
name = "NODE_ENV"
value = "production"

[scaling]
minReplicas = 1
maxReplicas = 10
targetCPU = 70
targetMemory = 80
```

#### Kubernetes HPA
```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: shitake-node-worker-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: shitake-node-worker
  minReplicas: 2
  maxReplicas: 20
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
  - type: Resource
    resource:
      name: memory
      target:
        type: Utilization
        averageUtilization: 80
```

### Database Scaling
```sql
-- Connection pooling
-- Configure in Supabase dashboard or use external pooler

-- Read replicas for analytics
-- Set up in Supabase Pro plan

-- Partitioning for large tables
CREATE TABLE events_2024 PARTITION OF events
FOR VALUES FROM ('2024-01-01') TO ('2025-01-01');
```

## 🔄 Backup & Recovery

### Database Backups
```bash
# Automated Supabase backups (Pro plan)
# Manual backup
pg_dump $DATABASE_URL > backup-$(date +%Y%m%d).sql

# Restore from backup
psql $DATABASE_URL < backup-20240101.sql
```

### File Storage Backups
```bash
# Sync Supabase storage to S3
aws s3 sync supabase-storage s3://your-backup-bucket/storage/

# Automated backup script
#!/bin/bash
DATE=$(date +%Y%m%d)
pg_dump $DATABASE_URL | gzip > "db-backup-$DATE.sql.gz"
aws s3 cp "db-backup-$DATE.sql.gz" s3://your-backup-bucket/db/
```

## 🐛 Debugging

### Development Debugging
```bash
# Debug with logs
npm run dev --workspace=apps/worker-node 2>&1 | tee debug.log

# Debug Python worker
cd apps/worker-py
python -m debugpy --listen 5678 --wait-for-client src/main.py

# Debug with Redis CLI
redis-cli -u $UPSTASH_REDIS_URL
> MONITOR  # Watch all commands
> LRANGE jobs:extract 0 -1  # List queue contents
```

### Production Debugging
```bash
# Check worker status
curl https://your-worker.com/health | jq

# Check queue depths
redis-cli -u $REDIS_URL llen jobs:extract
redis-cli -u $REDIS_URL llen jobs:cards

# Check recent errors
psql $DATABASE_URL -c "
SELECT * FROM events 
WHERE level = 'error' 
AND ts > NOW() - INTERVAL '1 hour'
ORDER BY ts DESC;
"
```

## 📋 Deployment Checklist

### Pre-deployment
- [ ] All environment variables configured
- [ ] Database migrations applied
- [ ] Feature flags configured
- [ ] Health checks passing
- [ ] Tests passing
- [ ] Security scan completed

### Post-deployment
- [ ] Health checks responding
- [ ] Queue processing working
- [ ] File uploads working
- [ ] LLM integration working
- [ ] Monitoring configured
- [ ] Alerts configured
- [ ] Backup strategy implemented

### Rollback Plan
```bash
# Quick rollback steps
1. Revert to previous Docker image tags
2. Restore database from backup if needed
3. Clear Redis queues if corrupted
4. Update DNS if using blue-green deployment
```

## 🎯 Production Best Practices

1. **Resource Limits**: Set memory/CPU limits for all containers
2. **Graceful Shutdown**: Handle SIGTERM properly in workers
3. **Circuit Breakers**: Implement for external API calls
4. **Retry Logic**: Exponential backoff with jitter
5. **Dead Letter Queues**: Handle permanently failed jobs
6. **Monitoring**: Comprehensive metrics and alerting
7. **Documentation**: Keep deployment docs updated
8. **Testing**: Regular disaster recovery drills

---

**Need help with deployment? Check our [troubleshooting guide](troubleshooting.md) or [open an issue](https://github.com/your-org/shitake-learn-web/issues).**
