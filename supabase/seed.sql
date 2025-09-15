-- Seed data for ShitakeLearn Web

-- Feature flags with default values
INSERT INTO public.feature_flags (key, value, description, is_active) VALUES
    ('llm_config', 
     '{"llm_default": "gpt-4o-mini", "canary": {"gpt-4o": 0.1, "claude-3-haiku": 0.05}}', 
     'LLM model configuration with canary routing',
     true),
    ('ocr_config',
     '{"primary": "tesseract", "fallback": "paddle", "cloud_fallback": false}',
     'OCR engine configuration and fallback order',
     true),
    ('processing_limits',
     '{"max_file_size_mb": 50, "max_pages": 100, "max_cards_per_job": 200}',
     'Processing limits to control costs',
     true),
    ('rate_limits',
     '{"free": {"daily": 10, "monthly": 100}, "pro": {"daily": 100, "monthly": 1000}}',
     'Rate limiting configuration by subscription tier',
     true),
    ('ui_config',
     '{"enable_drag_drop": true, "show_processing_details": true, "enable_preview": true}',
     'UI feature toggles',
     true),
    ('maintenance_mode',
     '{"enabled": false, "message": "System maintenance in progress"}',
     'Maintenance mode toggle',
     true),
    ('canary_config',
     '{"auto_rollback_threshold": 0.15, "min_samples": 50, "rollback_cooldown_minutes": 10}',
     'Automated canary rollback configuration',
     true);

-- Create an admin user for testing (replace with actual admin user ID)
-- This would normally be done through the Supabase dashboard
-- INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data)
-- VALUES (
--     'admin-user-id-here',
--     'admin@shitakelearn.com',
--     crypt('admin-password', gen_salt('bf')),
--     NOW(),
--     NOW(),
--     NOW(),
--     '{"role": "admin"}'
-- ) ON CONFLICT DO NOTHING;

-- Sample language configurations
INSERT INTO public.feature_flags (key, value, description, is_active) VALUES
    ('language_config',
     '{
        "supported_languages": {
            "en": {"name": "English", "tesseract_code": "eng", "difficulty_levels": ["beginner", "intermediate", "advanced"]},
            "es": {"name": "Spanish", "tesseract_code": "spa", "difficulty_levels": ["beginner", "intermediate", "advanced"]},
            "fr": {"name": "French", "tesseract_code": "fra", "difficulty_levels": ["beginner", "intermediate", "advanced"]},
            "de": {"name": "German", "tesseract_code": "deu", "difficulty_levels": ["beginner", "intermediate", "advanced"]},
            "it": {"name": "Italian", "tesseract_code": "ita", "difficulty_levels": ["beginner", "intermediate", "advanced"]},
            "pt": {"name": "Portuguese", "tesseract_code": "por", "difficulty_levels": ["beginner", "intermediate", "advanced"]},
            "zh": {"name": "Chinese", "tesseract_code": "chi_sim", "difficulty_levels": ["beginner", "intermediate", "advanced"]},
            "ja": {"name": "Japanese", "tesseract_code": "jpn", "difficulty_levels": ["beginner", "intermediate", "advanced"]},
            "ko": {"name": "Korean", "tesseract_code": "kor", "difficulty_levels": ["beginner", "intermediate", "advanced"]},
            "ar": {"name": "Arabic", "tesseract_code": "ara", "difficulty_levels": ["beginner", "intermediate", "advanced"]},
            "ru": {"name": "Russian", "tesseract_code": "rus", "difficulty_levels": ["beginner", "intermediate", "advanced"]}
        }
     }',
     'Language support configuration including Tesseract codes',
     true);

-- Cost optimization flags
INSERT INTO public.feature_flags (key, value, description, is_active) VALUES
    ('cost_optimization',
     '{
        "cache_ttl_hours": 720,
        "enable_deduplication": true,
        "max_concurrent_llm_calls": 3,
        "chunk_size_tokens": 1200,
        "chunk_overlap_tokens": 100,
        "enable_smart_chunking": true
     }',
     'Cost optimization settings for processing pipeline',
     true);

-- Monitoring and alerting configuration
INSERT INTO public.feature_flags (key, value, description, is_active) VALUES
    ('monitoring_config',
     '{
        "enable_tracing": true,
        "log_level": "info",
        "metrics_retention_days": 30,
        "alert_thresholds": {
            "error_rate": 0.05,
            "avg_processing_time_minutes": 10,
            "queue_depth": 100
        }
     }',
     'Monitoring and alerting configuration',
     true);

-- Integration settings
INSERT INTO public.feature_flags (key, value, description, is_active) VALUES
    ('integrations',
     '{
        "ollama": {
            "enabled": true,
            "default_endpoint": "http://localhost:11434",
            "timeout_seconds": 300
        },
        "openai": {
            "enabled": true,
            "model_fallbacks": ["gpt-4o-mini", "gpt-3.5-turbo"],
            "timeout_seconds": 120
        },
        "anthropic": {
            "enabled": false,
            "model_fallbacks": ["claude-3-haiku-20240307"],
            "timeout_seconds": 120
        }
     }',
     'External service integration settings',
     true);

-- Clean up old rate limit entries (older than 7 days)
-- This would normally be run by a scheduled job
-- DELETE FROM public.rate_limits WHERE created_at < NOW() - INTERVAL '7 days';

-- Clean up old events (older than 30 days)  
-- DELETE FROM public.events WHERE ts < NOW() - INTERVAL '30 days';

-- Create some example model metrics for testing
INSERT INTO public.model_metrics (model_name, success_count, failure_count, avg_latency_ms, total_tokens_used, window_start) VALUES
    ('gpt-4o-mini', 45, 2, 1200, 15000, date_trunc('hour', NOW() - INTERVAL '1 hour')),
    ('gpt-4o', 8, 1, 2800, 8500, date_trunc('hour', NOW() - INTERVAL '1 hour')),
    ('claude-3-haiku', 12, 0, 900, 5200, date_trunc('hour', NOW() - INTERVAL '1 hour'));

COMMIT;
