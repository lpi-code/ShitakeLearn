"""Response models for the Python worker."""

from typing import Optional, Dict, Any, List

from pydantic import BaseModel, Field


class ExtractionResult(BaseModel):
    """Result of text extraction operation."""
    
    success: bool = Field(..., description="Whether extraction was successful")
    extracted_text_path: str = Field(..., description="Path to extracted text file")
    text_length: int = Field(..., description="Length of extracted text in characters")
    word_count: int = Field(..., description="Number of words extracted")
    confidence: float = Field(..., description="Confidence score (0.0 to 1.0)")
    ocr_method: str = Field(..., description="OCR method used")
    processing_time_ms: int = Field(..., description="Processing time in milliseconds")
    metadata: Optional[Dict[str, Any]] = Field(None, description="Additional metadata")
    error: Optional[str] = Field(None, description="Error message if extraction failed")
    
    class Config:
        json_schema_extra = {
            "example": {
                "success": True,
                "extracted_text_path": "user123/extracted/upload456.txt",
                "text_length": 1500,
                "word_count": 250,
                "confidence": 0.95,
                "ocr_method": "tesseract",
                "processing_time_ms": 3500,
                "metadata": {
                    "pages_processed": 3,
                    "images_found": 2,
                    "language_detected": "en"
                }
            }
        }


class QueueStatus(BaseModel):
    """Queue status information."""
    
    queue_name: str
    pending_jobs: int
    processing_jobs: int
    failed_jobs: int
    completed_jobs: int
    last_processed: Optional[str] = None
    
    
class ProcessingStats(BaseModel):
    """Processing statistics."""
    
    total_processed: int
    successful: int
    failed: int
    average_processing_time: float
    methods_used: Dict[str, int]
    
    
class OCRQualityMetrics(BaseModel):
    """OCR quality assessment metrics."""
    
    confidence_score: float = Field(..., ge=0.0, le=1.0)
    word_count: int = Field(..., ge=0)
    line_count: int = Field(..., ge=0)
    character_count: int = Field(..., ge=0)
    has_structure: bool = Field(..., description="Whether text has structural elements")
    language_consistency: float = Field(..., ge=0.0, le=1.0)
    noise_level: float = Field(..., ge=0.0, le=1.0)
    
    
class FileAnalysis(BaseModel):
    """Analysis of input file characteristics."""
    
    file_size: int
    file_type: str
    page_count: Optional[int] = None
    image_count: Optional[int] = None
    has_text_layer: Optional[bool] = None
    estimated_complexity: str  # "simple", "moderate", "complex"
    recommended_method: str


class ExtractionStep(BaseModel):
    """Individual step in extraction process."""
    
    step_name: str
    status: str  # "pending", "running", "completed", "failed"
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    duration_ms: Optional[int] = None
    output: Optional[str] = None
    error: Optional[str] = None


class DetailedExtractionResult(ExtractionResult):
    """Detailed extraction result with step-by-step information."""
    
    file_analysis: FileAnalysis
    quality_metrics: OCRQualityMetrics
    extraction_steps: List[ExtractionStep]
    fallback_methods_tried: List[str]
