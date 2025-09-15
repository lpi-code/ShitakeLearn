"""Request models for the Python worker."""

from typing import Optional, Dict, Any

from pydantic import BaseModel, Field


class ExtractRequest(BaseModel):
    """Request model for text extraction."""
    
    source_path: str = Field(..., description="Path to source file in storage")
    output_path: str = Field(..., description="Path where extracted text should be saved")
    content_type: str = Field(..., description="MIME type of the source file")
    lang_src: str = Field(..., description="Source language code (e.g. 'en', 'fr')")
    upload_id: Optional[str] = Field(None, description="Upload ID for tracking")
    
    class Config:
        json_schema_extra = {
            "example": {
                "source_path": "user123/source/upload456.pdf",
                "output_path": "user123/extracted/upload456.txt", 
                "content_type": "application/pdf",
                "lang_src": "en",
                "upload_id": "upload456"
            }
        }


class QueueJob(BaseModel):
    """Queue job model."""
    
    upload_id: str
    source_file_path: str
    content_type: str
    lang_src: str
    output_path: str
    created_at: Optional[str] = None
    
    
class HealthResponse(BaseModel):
    """Health check response model."""
    
    status: str = Field(..., description="Overall health status")
    version: str = Field(..., description="Application version")
    services: Dict[str, bool] = Field(..., description="Status of individual services")
    uptime: int = Field(..., description="Uptime in seconds")
    
    class Config:
        json_schema_extra = {
            "example": {
                "status": "healthy",
                "version": "1.0.0",
                "services": {
                    "extraction": True,
                    "ocr_tesseract": True,
                    "ocr_paddle": True,
                    "supabase": True,
                    "redis": True
                },
                "uptime": 3600
            }
        }
