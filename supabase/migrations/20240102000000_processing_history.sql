-- Migration: Add processing history table and update schema for streamlined processing
-- This migration removes file storage dependencies and adds processing history tracking

-- Drop old file-dependent columns from uploads table
ALTER TABLE public.uploads 
DROP COLUMN IF EXISTS source_file_path,
DROP COLUMN IF EXISTS source_mime;

-- Create processing_history table for tracking processing sessions
CREATE TABLE public.processing_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    session_id UUID NOT NULL,
    status TEXT NOT NULL CHECK (status IN (
        'started', 
        'extraction_completed', 
        'completed_from_cache', 
        'completed', 
        'failed'
    )),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add indexes for performance
CREATE INDEX idx_processing_history_user_id ON public.processing_history(user_id);
CREATE INDEX idx_processing_history_session_id ON public.processing_history(session_id);
CREATE INDEX idx_processing_history_status ON public.processing_history(status);
CREATE INDEX idx_processing_history_created_at ON public.processing_history(created_at DESC);

-- Update uploads table to focus on content hash and processing results
ALTER TABLE public.uploads 
ADD COLUMN IF NOT EXISTS processing_session_id UUID,
ADD COLUMN IF NOT EXISTS file_name TEXT,
ADD COLUMN IF NOT EXISTS file_size_bytes INTEGER;

-- Add index for processing session tracking
CREATE INDEX idx_uploads_processing_session ON public.uploads(processing_session_id);

-- Create a view for processing summary (combining uploads and history)
CREATE OR REPLACE VIEW public.processing_summary AS
SELECT 
    u.id as upload_id,
    u.user_id,
    u.processing_session_id,
    u.file_name,
    u.file_size_bytes,
    u.content_hash,
    u.lang_src,
    u.lang_tgt,
    u.subject,
    u.status as final_status,
    u.created_at as upload_created_at,
    u.updated_at as upload_updated_at,
    o.card_count,
    o.model_used,
    o.tokens_used,
    o.processing_time_ms,
    (
        SELECT jsonb_agg(
            jsonb_build_object(
                'status', ph.status,
                'metadata', ph.metadata,
                'created_at', ph.created_at
            ) ORDER BY ph.created_at
        )
        FROM public.processing_history ph 
        WHERE ph.session_id = u.processing_session_id
    ) as processing_steps
FROM public.uploads u
LEFT JOIN public.outputs o ON o.upload_id = u.id;

-- Update the upload status function to handle processing sessions
CREATE OR REPLACE FUNCTION update_upload_status_with_session(
    p_session_id UUID,
    p_status upload_status,
    p_message TEXT DEFAULT NULL,
    p_error_message TEXT DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
    UPDATE public.uploads 
    SET 
        status = p_status,
        updated_at = NOW()
    WHERE processing_session_id = p_session_id;
    
    -- Also log to events table if upload_id exists
    INSERT INTO public.events (upload_id, phase, message, level, metadata)
    SELECT 
        u.id,
        CASE 
            WHEN p_status IN ('extracting', 'ocr_local', 'ocr_paddle', 'ocr_cloud') THEN 'extract'::job_phase
            WHEN p_status IN ('llm_pass1', 'llm_pass2', 'dedup') THEN 'cards'::job_phase
            WHEN p_status = 'error' THEN 'error'::job_phase
            ELSE 'ingest'::job_phase
        END,
        COALESCE(p_message, 'Status updated to ' || p_status::text),
        CASE WHEN p_status = 'error' THEN 'error' ELSE 'info' END,
        jsonb_build_object(
            'status', p_status,
            'session_id', p_session_id,
            'error_message', p_error_message
        )
    FROM public.uploads u 
    WHERE u.processing_session_id = p_session_id;
END;
$$;

-- Grant permissions
GRANT SELECT, INSERT ON public.processing_history TO authenticated;
GRANT SELECT ON public.processing_summary TO authenticated;
GRANT EXECUTE ON FUNCTION update_upload_status_with_session TO authenticated;