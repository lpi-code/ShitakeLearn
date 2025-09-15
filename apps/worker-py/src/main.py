#!/usr/bin/env python3
"""
Python Worker for OCR and Text Extraction
Handles file processing for PDFs, PowerPoint files, and images
"""

import asyncio
import logging
import os
import sys
from contextlib import asynccontextmanager
from pathlib import Path

import structlog
import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from prometheus_client import generate_latest, CONTENT_TYPE_LATEST

# Add src to path for local imports
sys.path.insert(0, str(Path(__file__).parent))

from config import get_settings
from services.extraction_service import ExtractionService
from services.queue_service import QueueService
from models.requests import ExtractRequest, HealthResponse
from models.responses import ExtractionResult

# Configure structured logging
structlog.configure(
    processors=[
        structlog.stdlib.filter_by_level,
        structlog.stdlib.add_logger_name,
        structlog.stdlib.add_log_level,
        structlog.stdlib.PositionalArgumentsFormatter(),
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.StackInfoRenderer(),
        structlog.processors.format_exc_info,
        structlog.processors.UnicodeDecoder(),
        structlog.processors.JSONRenderer()
    ],
    context_class=dict,
    logger_factory=structlog.stdlib.LoggerFactory(),
    wrapper_class=structlog.stdlib.BoundLogger,
    cache_logger_on_first_use=True,
)

logger = structlog.get_logger()

# Global services
extraction_service: ExtractionService = None
queue_service: QueueService = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Manage application lifecycle"""
    global extraction_service, queue_service
    
    settings = get_settings()
    logger.info("Starting Python worker", version=settings.app_version)
    
    try:
        # Initialize services
        extraction_service = ExtractionService(settings)
        queue_service = QueueService(settings)
        
        # Start queue consumer
        queue_task = asyncio.create_task(queue_service.start_consumer())
        
        logger.info("Python worker started successfully")
        yield
        
    except Exception as e:
        logger.error("Failed to start Python worker", error=str(e))
        raise
    finally:
        # Cleanup
        if queue_service:
            await queue_service.stop()
        logger.info("Python worker stopped")


# Create FastAPI app
app = FastAPI(
    title="ShitakeLearn Python Worker",
    description="OCR and text extraction service for document processing",
    version=get_settings().app_version,
    lifespan=lifespan,
)

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Configure appropriately for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/", response_model=dict)
async def root():
    """Root endpoint"""
    return {
        "service": "shitake-learn-python-worker",
        "version": get_settings().app_version,
        "status": "running",
    }


@app.get("/health", response_model=HealthResponse)
async def health_check():
    """Health check endpoint"""
    settings = get_settings()
    
    # Check service dependencies
    services = {
        "extraction": True,  # Always available
        "ocr_tesseract": extraction_service.is_tesseract_available() if extraction_service else False,
        "ocr_paddle": extraction_service.is_paddle_available() if extraction_service else False,
        "supabase": await queue_service.check_supabase() if queue_service else False,
        "redis": await queue_service.check_redis() if queue_service else False,
    }
    
    # Determine overall status
    critical_services = ["extraction", "supabase", "redis"]
    critical_healthy = all(services.get(service, False) for service in critical_services)
    
    status = "healthy" if critical_healthy else "degraded"
    
    return HealthResponse(
        status=status,
        version=settings.app_version,
        services=services,
        uptime=0,  # Could implement uptime tracking
    )


@app.get("/ready")
async def readiness_check():
    """Kubernetes readiness probe"""
    if not extraction_service or not queue_service:
        raise HTTPException(status_code=503, detail="Services not initialized")
    
    return {"ready": True}


@app.get("/live") 
async def liveness_check():
    """Kubernetes liveness probe"""
    return {"alive": True}


@app.get("/metrics")
async def metrics():
    """Prometheus metrics endpoint"""
    from prometheus_client import CONTENT_TYPE_LATEST, generate_latest
    
    return generate_latest(), 200, {"Content-Type": CONTENT_TYPE_LATEST}


@app.post("/extract", response_model=ExtractionResult)
async def extract_text(request: ExtractRequest):
    """Manual text extraction endpoint (for testing)"""
    if not extraction_service:
        raise HTTPException(status_code=503, detail="Extraction service not available")
    
    try:
        result = await extraction_service.extract_text(
            source_path=request.source_path,
            output_path=request.output_path,
            content_type=request.content_type,
            lang_src=request.lang_src,
        )
        return result
    except Exception as e:
        logger.error("Text extraction failed", error=str(e), request=request.dict())
        raise HTTPException(status_code=500, detail=f"Extraction failed: {str(e)}")


@app.get("/status/queue")
async def queue_status():
    """Queue status endpoint"""
    if not queue_service:
        raise HTTPException(status_code=503, detail="Queue service not available")
    
    return await queue_service.get_status()


@app.post("/admin/process-queue")
async def process_queue_manually():
    """Manual queue processing (for testing)"""
    if not queue_service:
        raise HTTPException(status_code=503, detail="Queue service not available")
    
    processed = await queue_service.process_pending_jobs()
    return {"processed": processed}


if __name__ == "__main__":
    settings = get_settings()
    
    # Configure logging level
    logging.basicConfig(
        level=getattr(logging, settings.log_level.upper()),
        format="%(message)s",
    )
    
    # Run the server
    uvicorn.run(
        "main:app",
        host=settings.host,
        port=settings.port,
        reload=settings.environment == "development",
        log_config=None,  # Use our structlog configuration
        access_log=False,  # We'll handle access logging ourselves
    )
