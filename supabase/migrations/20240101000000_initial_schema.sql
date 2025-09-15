-- Initial schema for ShitakeLearn Web
-- Create custom types

-- Upload status enum
CREATE TYPE upload_status AS ENUM (
    'uploaded',
    'queued', 
    'extracting',
    'ocr_local',
    'ocr_paddle', 
    'ocr_cloud',
    'chunking',
    'llm_pass1',
    'llm_pass2',
    'dedup',
    'done',
    'error'
);

-- Job phase enum
CREATE TYPE job_phase AS ENUM (
    'ingest',
    'extract', 
    'cards',
    'error'
);

-- Language codes enum
CREATE TYPE language_code AS ENUM (
    'en', 'es', 'fr', 'de', 'it', 'pt', 'zh', 'ja', 'ko', 'ar', 'ru'
);

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Users table (extends Supabase auth.users)
CREATE TABLE public.users (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    subscription_tier TEXT DEFAULT 'free' CHECK (subscription_tier IN ('free', 'pro', 'enterprise')),
    usage_quota_daily INTEGER DEFAULT 10,
    usage_quota_monthly INTEGER DEFAULT 100,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Uploads table
CREATE TABLE public.uploads (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    status upload_status NOT NULL DEFAULT 'uploaded',
    source_file_path TEXT NOT NULL,
    source_mime TEXT NOT NULL,
    content_hash TEXT,
    meta JSONB DEFAULT '{}',
    lang_src language_code NOT NULL,
    lang_tgt language_code NOT NULL,
    subject TEXT,
    stats JSONB DEFAULT '{}',
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Outputs table
CREATE TABLE public.outputs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    upload_id UUID NOT NULL REFERENCES public.uploads(id) ON DELETE CASCADE,
    markdown_path TEXT NOT NULL,
    card_count INTEGER NOT NULL CHECK (card_count >= 0),
    glossary_json JSONB DEFAULT '{}',
    dedupe_stats JSONB DEFAULT '{}',
    model_used TEXT,
    tokens_used INTEGER,
    processing_time_ms INTEGER,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Feature flags table
CREATE TABLE public.feature_flags (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}',
    description TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Events table (append-only logs)
CREATE TABLE public.events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    upload_id UUID REFERENCES public.uploads(id) ON DELETE CASCADE,
    phase job_phase,
    message TEXT NOT NULL,
    level TEXT DEFAULT 'info' CHECK (level IN ('debug', 'info', 'warn', 'error')),
    metadata JSONB DEFAULT '{}',
    ts TIMESTAMPTZ DEFAULT NOW()
);

-- Rate limits table
CREATE TABLE public.rate_limits (
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    window_start TIMESTAMPTZ NOT NULL,
    window_type TEXT NOT NULL CHECK (window_type IN ('hour', 'day')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (user_id, endpoint, window_start, window_type)
);

-- Model metrics table for canary monitoring
CREATE TABLE public.model_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    model_name TEXT NOT NULL,
    success_count INTEGER DEFAULT 0,
    failure_count INTEGER DEFAULT 0,
    avg_latency_ms NUMERIC,
    total_tokens_used BIGINT DEFAULT 0,
    window_start TIMESTAMPTZ NOT NULL,
    window_type TEXT DEFAULT 'hour' CHECK (window_type IN ('hour', 'day')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (model_name, window_start, window_type)
);

-- Indexes for performance
CREATE INDEX idx_uploads_user_id ON public.uploads(user_id);
CREATE INDEX idx_uploads_status ON public.uploads(status);
CREATE INDEX idx_uploads_content_hash ON public.uploads(content_hash) WHERE content_hash IS NOT NULL;
CREATE INDEX idx_uploads_created_at ON public.uploads(created_at DESC);
CREATE INDEX idx_uploads_user_status ON public.uploads(user_id, status);

CREATE INDEX idx_outputs_upload_id ON public.outputs(upload_id);
CREATE INDEX idx_outputs_created_at ON public.outputs(created_at DESC);

CREATE INDEX idx_events_upload_id ON public.events(upload_id);
CREATE INDEX idx_events_phase ON public.events(phase);
CREATE INDEX idx_events_ts ON public.events(ts DESC);
CREATE INDEX idx_events_upload_phase ON public.events(upload_id, phase);

CREATE INDEX idx_rate_limits_user_endpoint ON public.rate_limits(user_id, endpoint);
CREATE INDEX idx_rate_limits_window ON public.rate_limits(window_start, window_type);

CREATE INDEX idx_model_metrics_model_window ON public.model_metrics(model_name, window_start, window_type);

-- Triggers for updated_at columns
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_users_updated_at 
    BEFORE UPDATE ON public.users 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_uploads_updated_at 
    BEFORE UPDATE ON public.uploads 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_feature_flags_updated_at 
    BEFORE UPDATE ON public.feature_flags 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Row Level Security (RLS) policies
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.uploads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outputs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.model_metrics ENABLE ROW LEVEL SECURITY;

-- Users can only see their own data
CREATE POLICY "Users can view own profile" ON public.users
    FOR ALL USING (auth.uid() = id);

CREATE POLICY "Users can view own uploads" ON public.uploads
    FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can view own outputs" ON public.outputs
    FOR SELECT USING (
        auth.uid() IN (
            SELECT user_id FROM public.uploads WHERE id = upload_id
        )
    );

CREATE POLICY "Users can view own events" ON public.events
    FOR SELECT USING (
        auth.uid() IN (
            SELECT user_id FROM public.uploads WHERE id = upload_id
        )
    );

CREATE POLICY "Users can view own rate limits" ON public.rate_limits
    FOR SELECT USING (auth.uid() = user_id);

-- Feature flags are read-only for regular users
CREATE POLICY "Anyone can view active feature flags" ON public.feature_flags
    FOR SELECT USING (is_active = true);

-- Admin users can manage feature flags (check app_metadata.role = 'admin')
CREATE POLICY "Admins can manage feature flags" ON public.feature_flags
    FOR ALL USING (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    );

-- Model metrics are admin-only
CREATE POLICY "Admins can view model metrics" ON public.model_metrics
    FOR SELECT USING (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    );

-- Functions for common operations

-- Function to create or update user profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user() 
RETURNS trigger AS $$
BEGIN
    INSERT INTO public.users (id, email)
    VALUES (new.id, new.email)
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        updated_at = NOW();
    RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger for new user creation
CREATE TRIGGER on_auth_user_created
    AFTER INSERT OR UPDATE ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Function to log events with automatic metadata
CREATE OR REPLACE FUNCTION public.log_event(
    p_upload_id UUID,
    p_phase job_phase,
    p_message TEXT,
    p_level TEXT DEFAULT 'info',
    p_metadata JSONB DEFAULT '{}'
)
RETURNS UUID AS $$
DECLARE
    event_id UUID;
BEGIN
    INSERT INTO public.events (upload_id, phase, message, level, metadata)
    VALUES (p_upload_id, p_phase, p_message, p_level, p_metadata)
    RETURNING id INTO event_id;
    
    RETURN event_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update upload status with event logging
CREATE OR REPLACE FUNCTION public.update_upload_status(
    p_upload_id UUID,
    p_status upload_status,
    p_message TEXT DEFAULT NULL,
    p_error_message TEXT DEFAULT NULL,
    p_stats JSONB DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
    current_user_id UUID;
    log_message TEXT;
BEGIN
    -- Get the user_id for the upload for logging
    SELECT user_id INTO current_user_id 
    FROM public.uploads 
    WHERE id = p_upload_id;
    
    IF current_user_id IS NULL THEN
        RETURN FALSE;
    END IF;
    
    -- Update the upload
    UPDATE public.uploads 
    SET 
        status = p_status,
        error_message = COALESCE(p_error_message, error_message),
        stats = COALESCE(p_stats, stats),
        updated_at = NOW()
    WHERE id = p_upload_id;
    
    -- Log the status change
    log_message := COALESCE(p_message, 'Status changed to ' || p_status::text);
    
    PERFORM public.log_event(
        p_upload_id,
        CASE 
            WHEN p_status IN ('uploaded', 'queued') THEN 'ingest'::job_phase
            WHEN p_status IN ('extracting', 'ocr_local', 'ocr_paddle', 'ocr_cloud') THEN 'extract'::job_phase
            WHEN p_status IN ('chunking', 'llm_pass1', 'llm_pass2', 'dedup', 'done') THEN 'cards'::job_phase
            ELSE 'error'::job_phase
        END,
        log_message,
        CASE WHEN p_status = 'error' THEN 'error' ELSE 'info' END,
        jsonb_build_object('status', p_status, 'error_message', p_error_message)
    );
    
    RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check rate limits
CREATE OR REPLACE FUNCTION public.check_rate_limit(
    p_user_id UUID,
    p_endpoint TEXT,
    p_window_type TEXT DEFAULT 'hour',
    p_limit INTEGER DEFAULT 100
)
RETURNS BOOLEAN AS $$
DECLARE
    current_window TIMESTAMPTZ;
    current_count INTEGER;
BEGIN
    -- Calculate window start
    IF p_window_type = 'hour' THEN
        current_window := date_trunc('hour', NOW());
    ELSE
        current_window := date_trunc('day', NOW());
    END IF;
    
    -- Get current count
    SELECT count INTO current_count
    FROM public.rate_limits
    WHERE user_id = p_user_id 
        AND endpoint = p_endpoint
        AND window_start = current_window
        AND window_type = p_window_type;
    
    -- Create entry if doesn't exist
    IF current_count IS NULL THEN
        INSERT INTO public.rate_limits (user_id, endpoint, count, window_start, window_type)
        VALUES (p_user_id, p_endpoint, 1, current_window, p_window_type);
        RETURN TRUE;
    END IF;
    
    -- Check limit
    IF current_count >= p_limit THEN
        RETURN FALSE;
    END IF;
    
    -- Increment counter
    UPDATE public.rate_limits 
    SET count = count + 1
    WHERE user_id = p_user_id 
        AND endpoint = p_endpoint
        AND window_start = current_window
        AND window_type = p_window_type;
    
    RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to record model metrics
CREATE OR REPLACE FUNCTION public.record_model_metrics(
    p_model_name TEXT,
    p_success BOOLEAN,
    p_latency_ms INTEGER DEFAULT NULL,
    p_tokens_used INTEGER DEFAULT NULL
)
RETURNS VOID AS $$
DECLARE
    current_window TIMESTAMPTZ;
BEGIN
    current_window := date_trunc('hour', NOW());
    
    INSERT INTO public.model_metrics (
        model_name, 
        success_count, 
        failure_count,
        avg_latency_ms,
        total_tokens_used,
        window_start
    ) VALUES (
        p_model_name,
        CASE WHEN p_success THEN 1 ELSE 0 END,
        CASE WHEN p_success THEN 0 ELSE 1 END,
        p_latency_ms,
        COALESCE(p_tokens_used, 0),
        current_window
    )
    ON CONFLICT (model_name, window_start, window_type) 
    DO UPDATE SET
        success_count = model_metrics.success_count + CASE WHEN p_success THEN 1 ELSE 0 END,
        failure_count = model_metrics.failure_count + CASE WHEN p_success THEN 0 ELSE 1 END,
        avg_latency_ms = 
            CASE 
                WHEN p_latency_ms IS NOT NULL THEN
                    COALESCE(
                        (model_metrics.avg_latency_ms + p_latency_ms) / 2,
                        p_latency_ms
                    )
                ELSE model_metrics.avg_latency_ms
            END,
        total_tokens_used = model_metrics.total_tokens_used + COALESCE(p_tokens_used, 0);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
