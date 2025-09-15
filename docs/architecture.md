# 🏗️ ShitakeLearn Architecture

## System Overview

```mermaid
graph TB
    subgraph "Frontend Layer"
        UI[🌐 Next.js Web App<br/>TypeScript + Tailwind]
        AUTH[🔐 Supabase Auth<br/>Email + OAuth]
    end

    subgraph "API Layer"
        API[⚡ Next.js API Routes<br/>Serverless Functions]
        MW[🛡️ Middleware<br/>Auth + Rate Limiting]
    end

    subgraph "Processing Pipeline"
        NW[🔄 Node Worker<br/>Job Orchestration]
        PW[🐍 Python Worker<br/>OCR + Extraction]
        
        subgraph "Queue System"
            Q1[📥 jobs:ingest]
            Q2[🔍 jobs:extract] 
            Q3[🧠 jobs:cards]
            DLQ[💀 jobs:dead]
        end
    end

    subgraph "LLM Layer"
        LLM1[🤖 OpenAI<br/>GPT-4, GPT-3.5]
        LLM2[🤖 Anthropic<br/>Claude-3]
        LLM3[🏠 Ollama<br/>Local Models]
        CANARY[🚦 Canary Router<br/>A/B Testing]
    end

    subgraph "Data Layer"
        DB[(🗄️ Supabase Postgres<br/>Users, Uploads, Events)]
        STORAGE[📁 Supabase Storage<br/>Files + Results]
        CACHE[(⚡ Upstash Redis<br/>Cache + Queues)]
    end

    subgraph "External Services"
        OCR1[👁️ Tesseract OCR]
        OCR2[🔍 PaddleOCR]
        OCR3[☁️ Azure/Google OCR<br/>Fallback]
    end

    %% User interactions
    USER[👤 User] --> UI
    UI --> AUTH
    UI --> API

    %% API flow
    API --> MW
    MW --> DB
    MW --> STORAGE
    MW --> CACHE

    %% Processing flow
    API --> Q1
    Q1 --> NW
    NW --> Q2
    Q2 --> PW
    PW --> Q3
    Q3 --> NW

    %% LLM routing
    NW --> CANARY
    CANARY --> LLM1
    CANARY --> LLM2
    CANARY --> LLM3

    %% OCR processing
    PW --> OCR1
    PW --> OCR2
    PW --> OCR3

    %% Data connections
    NW --> DB
    NW --> STORAGE
    NW --> CACHE
    PW --> DB
    PW --> STORAGE

    %% Queue connections
    CACHE --> Q1
    CACHE --> Q2
    CACHE --> Q3
    CACHE --> DLQ

    style USER fill:#e1f5fe
    style UI fill:#f3e5f5
    style API fill:#e8f5e8
    style DB fill:#fff3e0
    style STORAGE fill:#fff3e0
    style CACHE fill:#ffebee
    style NW fill:#e3f2fd
    style PW fill:#f1f8e9
    style CANARY fill:#fff8e1
```

## Component Details

### Frontend (Next.js 14)
```mermaid
graph LR
    subgraph "Next.js App"
        PAGES[📄 Pages<br/>/ /history /auth]
        COMP[🧩 Components<br/>Upload + Status + Auth]
        API_ROUTES[🔌 API Routes<br/>/api/uploads /api/health]
    end

    subgraph "UI Components"
        UPLOAD[📤 Upload Wizard<br/>Drag & Drop]
        STATUS[📊 Processing Status<br/>Real-time Updates]
        HISTORY[📚 History View<br/>Download Links]
        AUTH_FORM[🔑 Auth Form<br/>Login + Register]
    end

    PAGES --> COMP
    COMP --> UPLOAD
    COMP --> STATUS
    COMP --> HISTORY
    COMP --> AUTH_FORM
    PAGES --> API_ROUTES

    style PAGES fill:#e3f2fd
    style COMP fill:#f3e5f5
    style API_ROUTES fill:#e8f5e8
```

### Processing Pipeline
```mermaid
sequenceDiagram
    participant U as User
    participant API as Next.js API
    participant Q as Redis Queue
    participant NW as Node Worker
    participant PW as Python Worker
    participant LLM as LLM Service
    participant DB as Database
    participant S as Storage

    U->>API: Upload file
    API->>S: Store file
    API->>DB: Create upload record
    API->>Q: Enqueue ingest job
    
    Q->>NW: Process ingest job
    NW->>DB: Update status: queued
    
    alt Needs OCR/Extraction
        NW->>Q: Enqueue extract job
        Q->>PW: Process extract job
        PW->>S: Download file
        PW->>PW: OCR/Extract text
        PW->>S: Upload extracted text
        PW->>DB: Update status: chunking
        PW->>Q: Enqueue cards job
    else Text file
        NW->>NW: Direct to cards
    end
    
    Q->>NW: Process cards job
    NW->>S: Download extracted text
    NW->>LLM: Generate glossary
    NW->>DB: Update status: llm_pass1
    NW->>LLM: Generate flashcards
    NW->>DB: Update status: llm_pass2
    NW->>NW: Deduplicate cards
    NW->>DB: Update status: dedup
    NW->>S: Upload markdown
    NW->>DB: Create output record
    NW->>DB: Update status: done
    
    API->>U: Processing complete
    U->>API: Download flashcards
    API->>S: Generate signed URL
    S->>U: Download file
```

### Data Model
```mermaid
erDiagram
    USERS ||--o{ UPLOADS : creates
    UPLOADS ||--o| OUTPUTS : generates
    UPLOADS ||--o{ EVENTS : logs
    USERS ||--o{ RATE_LIMITS : tracked

    USERS {
        uuid id PK
        text email
        text subscription_tier
        int usage_quota_daily
        int usage_quota_monthly
        jsonb metadata
        timestamptz created_at
        timestamptz updated_at
    }

    UPLOADS {
        uuid id PK
        uuid user_id FK
        upload_status status
        text source_file_path
        text source_mime
        text content_hash
        jsonb meta
        language_code lang_src
        language_code lang_tgt
        text subject
        jsonb stats
        text error_message
        timestamptz created_at
        timestamptz updated_at
    }

    OUTPUTS {
        uuid id PK
        uuid upload_id FK
        text markdown_path
        int card_count
        jsonb glossary_json
        jsonb dedupe_stats
        text model_used
        int tokens_used
        int processing_time_ms
        timestamptz created_at
    }

    EVENTS {
        uuid id PK
        uuid upload_id FK
        job_phase phase
        text message
        text level
        jsonb metadata
        timestamptz ts
    }

    FEATURE_FLAGS {
        text key PK
        jsonb value
        text description
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    RATE_LIMITS {
        uuid user_id FK
        text endpoint
        int count
        timestamptz window_start
        text window_type
        timestamptz created_at
    }

    MODEL_METRICS {
        uuid id PK
        text model_name
        int success_count
        int failure_count
        numeric avg_latency_ms
        bigint total_tokens_used
        timestamptz window_start
        text window_type
        timestamptz created_at
    }
```

## Deployment Architecture

### Development Environment
```mermaid
graph TB
    subgraph "Local Development"
        DEV[💻 Developer Machine]
        
        subgraph "Docker Services"
            REDIS_DEV[Redis Container]
            PG_DEV[PostgreSQL Container]
        end
        
        subgraph "Local Processes"
            WEB_DEV[Next.js Dev Server<br/>:3000]
            NODE_DEV[Node Worker<br/>:8080]
            PY_DEV[Python Worker<br/>:8000]
        end
    end

    subgraph "External Services"
        SB_DEV[Supabase Project<br/>Database + Auth + Storage]
        REDIS_CLOUD[Upstash Redis<br/>Queue + Cache]
        LLM_DEV[OpenAI/Anthropic<br/>API Keys]
    end

    DEV --> WEB_DEV
    DEV --> NODE_DEV
    DEV --> PY_DEV
    
    WEB_DEV --> SB_DEV
    WEB_DEV --> REDIS_CLOUD
    NODE_DEV --> SB_DEV
    NODE_DEV --> REDIS_CLOUD
    NODE_DEV --> LLM_DEV
    PY_DEV --> SB_DEV
    PY_DEV --> REDIS_CLOUD

    style DEV fill:#e1f5fe
    style SB_DEV fill:#f3e5f5
    style REDIS_CLOUD fill:#ffebee
    style LLM_DEV fill:#e8f5e8
```

### Production Architecture
```mermaid
graph TB
    subgraph "CDN & Edge"
        CDN[🌐 Vercel Edge Network]
        LB[⚖️ Load Balancer]
    end

    subgraph "Serverless Frontend"
        VERCEL[▲ Vercel<br/>Next.js App + API]
    end

    subgraph "Container Platform"
        subgraph "Railway/Fly.io"
            NODE_PROD[🔄 Node Worker<br/>Autoscaling]
            PY_PROD[🐍 Python Worker<br/>Autoscaling]
        end
    end

    subgraph "Managed Services"
        SB_PROD[📊 Supabase<br/>Production Database]
        REDIS_PROD[⚡ Upstash Redis<br/>Production Cache]
        STORAGE_PROD[📁 Supabase Storage<br/>CDN + Files]
    end

    subgraph "LLM Services"
        OPENAI[🤖 OpenAI API]
        ANTHROPIC[🤖 Anthropic API]
        LOCAL[🏠 Self-hosted LLM<br/>Optional]
    end

    subgraph "Monitoring"
        METRICS[📈 Prometheus/Grafana]
        LOGS[📋 Structured Logging]
        ALERTS[🚨 Error Tracking]
    end

    USER[👤 Users] --> CDN
    CDN --> LB
    LB --> VERCEL
    
    VERCEL --> SB_PROD
    VERCEL --> REDIS_PROD
    VERCEL --> NODE_PROD
    
    NODE_PROD --> SB_PROD
    NODE_PROD --> REDIS_PROD
    NODE_PROD --> OPENAI
    NODE_PROD --> ANTHROPIC
    NODE_PROD --> LOCAL
    
    PY_PROD --> SB_PROD
    PY_PROD --> REDIS_PROD
    
    VERCEL --> STORAGE_PROD
    NODE_PROD --> STORAGE_PROD
    PY_PROD --> STORAGE_PROD

    NODE_PROD --> METRICS
    PY_PROD --> METRICS
    VERCEL --> LOGS
    NODE_PROD --> LOGS
    PY_PROD --> LOGS

    style USER fill:#e1f5fe
    style VERCEL fill:#f3e5f5
    style SB_PROD fill:#fff3e0
    style REDIS_PROD fill:#ffebee
```

## Queue Flow

```mermaid
flowchart TD
    START([🚀 Upload Started]) --> INGEST{📥 Ingest Queue}
    
    INGEST --> DETECT{🔍 File Type?}
    
    DETECT -->|PDF/PPT/Images| EXTRACT[🔍 Extract Queue]
    DETECT -->|Text Files| CARDS[🧠 Cards Queue]
    
    EXTRACT --> OCR{👁️ OCR Process}
    OCR -->|Success| CARDS
    OCR -->|Failure| ERROR[❌ Error State]
    
    CARDS --> LLM{🤖 LLM Process}
    LLM -->|Pass 1| GLOSSARY[📚 Build Glossary]
    GLOSSARY -->|Pass 2| GENERATE[✨ Generate Cards]
    GENERATE --> DEDUP[🔄 Deduplicate]
    DEDUP --> DONE[✅ Complete]
    
    LLM -->|Failure| RETRY{🔄 Retry?}
    RETRY -->|Yes| CARDS
    RETRY -->|No| DLQ[💀 Dead Letter Queue]
    
    ERROR --> DLQ
    DLQ --> MANUAL[👨‍💻 Manual Review]

    style START fill:#e8f5e8
    style DONE fill:#e8f5e8
    style ERROR fill:#ffebee
    style DLQ fill:#ffebee
    style MANUAL fill:#fff3e0
```

## Canary Deployment System

```mermaid
graph TB
    subgraph "Traffic Routing"
        ROUTER[🚦 Model Router<br/>Feature Flag Driven]
        
        subgraph "Model Selection"
            DEFAULT[🎯 Default Model<br/>85-90% Traffic]
            CANARY1[🧪 Canary Model A<br/>5-10% Traffic]
            CANARY2[🧪 Canary Model B<br/>5% Traffic]
        end
    end

    subgraph "Monitoring & Feedback"
        METRICS[📊 Model Metrics<br/>Success Rate + Latency]
        ALERTS[🚨 Auto-Rollback<br/>Error Threshold]
        MANUAL[👨‍💻 Manual Override<br/>Admin Controls]
    end

    REQUEST[📝 LLM Request] --> ROUTER
    ROUTER --> DEFAULT
    ROUTER --> CANARY1
    ROUTER --> CANARY2

    DEFAULT --> METRICS
    CANARY1 --> METRICS
    CANARY2 --> METRICS

    METRICS --> ALERTS
    ALERTS -->|High Error Rate| ROLLBACK[⏪ Reduce Canary %]
    MANUAL --> ROUTER

    style REQUEST fill:#e1f5fe
    style DEFAULT fill:#e8f5e8
    style CANARY1 fill:#fff8e1
    style CANARY2 fill:#fff8e1
    style ROLLBACK fill:#ffebee
```

## Cost Optimization Flow

```mermaid
graph TD
    INPUT[📄 Document Input] --> HASH{🔍 Content Hash}
    
    HASH -->|Cache Hit| CACHED[⚡ Return Cached Result<br/>~$0.001]
    HASH -->|Cache Miss| PROCESS[🔄 Process Document]
    
    PROCESS --> FILE_TYPE{📋 File Type?}
    
    FILE_TYPE -->|Text| DIRECT[📝 Direct Processing<br/>~$0.01]
    FILE_TYPE -->|PDF with Text| EXTRACT[📖 Text Extraction<br/>~$0.02]
    FILE_TYPE -->|Scanned/Image| OCR_LOCAL[👁️ Local OCR<br/>~$0.05]
    
    OCR_LOCAL -->|Low Quality| OCR_CLOUD[☁️ Cloud OCR<br/>~$0.20]
    
    DIRECT --> LLM_CHEAP[🤖 Cheap Model<br/>GPT-3.5: ~$0.05]
    EXTRACT --> LLM_CHEAP
    OCR_LOCAL --> LLM_CHEAP
    OCR_CLOUD --> LLM_CHEAP
    
    LLM_CHEAP -->|Canary %| LLM_PREMIUM[🤖 Premium Model<br/>GPT-4: ~$0.30]
    
    LLM_CHEAP --> CACHE_RESULT[💾 Cache Result<br/>30 day TTL]
    LLM_PREMIUM --> CACHE_RESULT
    
    CACHE_RESULT --> OUTPUT[📋 Flashcards Output]

    style CACHED fill:#e8f5e8
    style DIRECT fill:#e8f5e8
    style OCR_CLOUD fill:#ffebee
    style LLM_PREMIUM fill:#fff3e0
    style OUTPUT fill:#e1f5fe
```

## Security Architecture

```mermaid
graph TB
    subgraph "Authentication Layer"
        AUTH_FLOW[🔐 Supabase Auth]
        JWT[🎫 JWT Tokens]
        RLS[🛡️ Row Level Security]
    end

    subgraph "Authorization"
        MIDDLEWARE[🛡️ Next.js Middleware]
        API_GUARD[🚪 API Route Guards]
        ADMIN[👑 Admin Checks]
    end

    subgraph "Input Validation"
        ZOD[✅ Zod Schemas]
        FILE_VAL[📁 File Validation]
        RATE_LIMIT[⏱️ Rate Limiting]
    end

    subgraph "Data Protection"
        ENCRYPTION[🔒 At-Rest Encryption]
        SIGNED_URLS[🔗 Signed URLs]
        TEMP_CLEANUP[🧹 Temp File Cleanup]
    end

    USER[👤 User Request] --> AUTH_FLOW
    AUTH_FLOW --> JWT
    JWT --> MIDDLEWARE
    MIDDLEWARE --> API_GUARD
    API_GUARD --> ZOD
    ZOD --> FILE_VAL
    FILE_VAL --> RATE_LIMIT
    
    API_GUARD --> RLS
    API_GUARD --> ADMIN
    
    RATE_LIMIT --> ENCRYPTION
    ENCRYPTION --> SIGNED_URLS
    SIGNED_URLS --> TEMP_CLEANUP

    style USER fill:#e1f5fe
    style AUTH_FLOW fill:#e8f5e8
    style ENCRYPTION fill:#ffebee
    style TEMP_CLEANUP fill:#f3e5f5
```

## Scaling Strategy

```mermaid
graph LR
    subgraph "Traffic Levels"
        LOW[📊 Low Traffic<br/>< 100 requests/day]
        MEDIUM[📊 Medium Traffic<br/>100-10K requests/day]
        HIGH[📊 High Traffic<br/>10K+ requests/day]
    end

    subgraph "Scaling Response"
        SERVERLESS[⚡ Serverless Only<br/>$0-50/month]
        HYBRID[🔄 Hybrid Approach<br/>$50-500/month]
        DEDICATED[🏢 Dedicated Resources<br/>$500+/month]
    end

    subgraph "Cost Optimizations"
        CACHE[💾 Aggressive Caching]
        CHEAP_MODELS[🤖 Cheap Models First]
        BATCH[📦 Batch Processing]
        LOCAL_LLM[🏠 Local LLM Option]
    end

    LOW --> SERVERLESS
    MEDIUM --> HYBRID
    HIGH --> DEDICATED

    SERVERLESS --> CACHE
    HYBRID --> CHEAP_MODELS
    DEDICATED --> BATCH
    DEDICATED --> LOCAL_LLM

    style LOW fill:#e8f5e8
    style MEDIUM fill:#fff8e1
    style HIGH fill:#ffebee
    style SERVERLESS fill:#e1f5fe
    style LOCAL_LLM fill:#f3e5f5
```
