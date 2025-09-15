"""Configuration settings for the Python worker."""

import os
from functools import lru_cache
from typing import Optional

from pydantic import Field
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Application settings."""
    
    # Application
    app_name: str = Field(default="shitake-learn-python-worker", env="APP_NAME")
    app_version: str = Field(default="1.0.0", env="APP_VERSION")
    environment: str = Field(default="development", env="ENVIRONMENT")
    
    # Server
    host: str = Field(default="0.0.0.0", env="HOST")
    port: int = Field(default=8000, env="PORT")
    workers: int = Field(default=1, env="WORKERS")
    
    # Logging
    log_level: str = Field(default="INFO", env="LOG_LEVEL")
    log_format: str = Field(default="json", env="LOG_FORMAT")
    
    # Supabase
    supabase_url: str = Field(..., env="SUPABASE_URL")
    supabase_service_role_key: str = Field(..., env="SUPABASE_SERVICE_ROLE_KEY")
    
    # Redis
    redis_url: str = Field(..., env="UPSTASH_REDIS_URL")
    redis_password: Optional[str] = Field(default=None, env="UPSTASH_REDIS_TOKEN")
    
    # Queue settings
    queue_name: str = Field(default="jobs:extract", env="QUEUE_NAME")
    queue_poll_interval: int = Field(default=5, env="QUEUE_POLL_INTERVAL")
    max_concurrent_jobs: int = Field(default=2, env="MAX_CONCURRENT_JOBS")
    job_timeout: int = Field(default=300, env="JOB_TIMEOUT")  # 5 minutes
    
    # OCR settings
    tesseract_cmd: Optional[str] = Field(default=None, env="TESSERACT_CMD")
    tesseract_data_path: Optional[str] = Field(default=None, env="TESSDATA_PREFIX")
    paddle_ocr_enabled: bool = Field(default=True, env="PADDLE_OCR_ENABLED")
    paddle_ocr_lang: str = Field(default="en", env="PADDLE_OCR_LANG")
    
    # Processing settings
    max_file_size: int = Field(default=50 * 1024 * 1024, env="MAX_FILE_SIZE")  # 50MB
    temp_dir: str = Field(default="/tmp/shitake-worker", env="TEMP_DIR")
    
    # Image processing
    image_dpi: int = Field(default=300, env="IMAGE_DPI")
    image_quality_threshold: float = Field(default=0.7, env="IMAGE_QUALITY_THRESHOLD")
    
    # PDF processing
    pdf_extract_images: bool = Field(default=True, env="PDF_EXTRACT_IMAGES")
    pdf_ocr_threshold: int = Field(default=100, env="PDF_OCR_THRESHOLD")  # Min chars for text-based PDF
    
    # Cloud OCR (fallback)
    azure_cv_endpoint: Optional[str] = Field(default=None, env="AZURE_CV_ENDPOINT")
    azure_cv_key: Optional[str] = Field(default=None, env="AZURE_CV_KEY")
    google_cv_credentials: Optional[str] = Field(default=None, env="GOOGLE_APPLICATION_CREDENTIALS")
    
    # Monitoring
    sentry_dsn: Optional[str] = Field(default=None, env="SENTRY_DSN")
    metrics_enabled: bool = Field(default=True, env="METRICS_ENABLED")
    
    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        case_sensitive = False


@lru_cache()
def get_settings() -> Settings:
    """Get cached settings instance."""
    return Settings()


# Language code mappings for Tesseract
TESSERACT_LANG_MAP = {
    "en": "eng",
    "es": "spa", 
    "fr": "fra",
    "de": "deu",
    "it": "ita",
    "pt": "por",
    "zh": "chi_sim",
    "ja": "jpn",
    "ko": "kor",
    "ar": "ara",
    "ru": "rus",
}


def get_tesseract_lang(lang_code: str) -> str:
    """Get Tesseract language code from our language code."""
    return TESSERACT_LANG_MAP.get(lang_code, "eng")


# PaddleOCR language mappings
PADDLE_LANG_MAP = {
    "en": "en",
    "es": "es", 
    "fr": "fr",
    "de": "de",
    "it": "it",
    "pt": "pt",
    "zh": "ch",
    "ja": "japan",
    "ko": "korean",
    "ar": "ar",
    "ru": "ru",
}


def get_paddle_lang(lang_code: str) -> str:
    """Get PaddleOCR language code from our language code."""
    return PADDLE_LANG_MAP.get(lang_code, "en")


# File type detection
SUPPORTED_FORMATS = {
    # PDF
    "application/pdf": "pdf",
    
    # PowerPoint
    "application/vnd.ms-powerpoint": "ppt",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
    
    # Images
    "image/png": "image",
    "image/jpeg": "image", 
    "image/jpg": "image",
    "image/gif": "image",
    "image/bmp": "image",
    "image/tiff": "image",
    "image/webp": "image",
    
    # Documents
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "application/msword": "doc",
    "text/plain": "txt",
    "text/markdown": "md",
}


def get_file_type(content_type: str) -> str:
    """Get file type from MIME type."""
    return SUPPORTED_FORMATS.get(content_type, "unknown")
