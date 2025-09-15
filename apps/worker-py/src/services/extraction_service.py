"""Text extraction service for various document formats."""

import asyncio
import io
import os
import subprocess
import tempfile
import time
from pathlib import Path
from typing import Optional, Tuple, Dict, Any, List

import cv2
import numpy as np
import structlog
from PIL import Image
from supabase import create_client, Client

# Import extraction modules
from extractors.pdf_extractor import PDFExtractor
from extractors.pptx_extractor import PPTXExtractor
from extractors.image_extractor import ImageExtractor
from extractors.text_extractor import TextExtractor

from models.responses import ExtractionResult, FileAnalysis, OCRQualityMetrics
from config import Settings, get_file_type

logger = structlog.get_logger()


class ExtractionService:
    """Main service for text extraction from various document formats."""
    
    def __init__(self, settings: Settings):
        self.settings = settings
        self.supabase: Client = create_client(
            settings.supabase_url,
            settings.supabase_service_role_key
        )
        
        # Initialize extractors
        self.pdf_extractor = PDFExtractor(settings)
        self.pptx_extractor = PPTXExtractor(settings)
        self.image_extractor = ImageExtractor(settings)
        self.text_extractor = TextExtractor(settings)
        
        # Create temp directory
        Path(settings.temp_dir).mkdir(parents=True, exist_ok=True)
        
        logger.info("Extraction service initialized", 
                   temp_dir=settings.temp_dir,
                   tesseract_available=self.is_tesseract_available(),
                   paddle_available=self.is_paddle_available())
    
    async def extract_text(
        self,
        source_path: str,
        output_path: str,
        content_type: str,
        lang_src: str,
        upload_id: Optional[str] = None
    ) -> ExtractionResult:
        """Extract text from a file and save to storage."""
        
        start_time = time.time()
        logger.info("Starting text extraction",
                   upload_id=upload_id,
                   source_path=source_path,
                   content_type=content_type,
                   lang_src=lang_src)
        
        try:
            # Download file from storage
            local_file_path = await self._download_file(source_path)
            
            # Analyze file
            file_analysis = await self._analyze_file(local_file_path, content_type)
            
            # Extract text based on file type
            file_type = get_file_type(content_type)
            extracted_text, confidence, method = await self._extract_by_type(
                local_file_path, file_type, lang_src, file_analysis
            )
            
            # Assess quality
            quality_metrics = self._assess_text_quality(extracted_text, confidence)
            
            # Upload extracted text to storage
            await self._upload_text(extracted_text, output_path)
            
            # Clean up local file
            os.unlink(local_file_path)
            
            processing_time = int((time.time() - start_time) * 1000)
            
            result = ExtractionResult(
                success=True,
                extracted_text_path=output_path,
                text_length=len(extracted_text),
                word_count=len(extracted_text.split()),
                confidence=quality_metrics.confidence_score,
                ocr_method=method,
                processing_time_ms=processing_time,
                metadata={
                    "file_analysis": file_analysis.dict(),
                    "quality_metrics": quality_metrics.dict(),
                    "language": lang_src,
                }
            )
            
            logger.info("Text extraction completed successfully",
                       upload_id=upload_id,
                       text_length=result.text_length,
                       word_count=result.word_count,
                       confidence=result.confidence,
                       method=method,
                       processing_time=processing_time)
            
            return result
            
        except Exception as e:
            processing_time = int((time.time() - start_time) * 1000)
            error_msg = str(e)
            
            logger.error("Text extraction failed",
                        upload_id=upload_id,
                        source_path=source_path,
                        error=error_msg,
                        processing_time=processing_time)
            
            return ExtractionResult(
                success=False,
                extracted_text_path="",
                text_length=0,
                word_count=0,
                confidence=0.0,
                ocr_method="none",
                processing_time_ms=processing_time,
                error=error_msg
            )
    
    async def _download_file(self, source_path: str) -> str:
        """Download file from Supabase storage to local temp file."""
        
        try:
            # Download file from storage
            response = self.supabase.storage.from_("uploads").download(source_path)
            
            if not response:
                raise Exception(f"Failed to download file from {source_path}")
            
            # Create temporary file
            suffix = Path(source_path).suffix
            with tempfile.NamedTemporaryFile(
                delete=False, 
                suffix=suffix,
                dir=self.settings.temp_dir
            ) as temp_file:
                temp_file.write(response)
                temp_file_path = temp_file.name
            
            logger.debug("File downloaded successfully",
                        source_path=source_path,
                        local_path=temp_file_path,
                        size=len(response))
            
            return temp_file_path
            
        except Exception as e:
            logger.error("Failed to download file",
                        source_path=source_path,
                        error=str(e))
            raise
    
    async def _analyze_file(self, file_path: str, content_type: str) -> FileAnalysis:
        """Analyze file characteristics to determine best extraction approach."""
        
        file_stats = os.stat(file_path)
        file_type = get_file_type(content_type)
        
        analysis = FileAnalysis(
            file_size=file_stats.st_size,
            file_type=file_type,
            estimated_complexity="simple",
            recommended_method="direct"
        )
        
        try:
            if file_type == "pdf":
                analysis = await self._analyze_pdf(file_path, analysis)
            elif file_type in ["ppt", "pptx"]:
                analysis = await self._analyze_pptx(file_path, analysis)
            elif file_type == "image":
                analysis = await self._analyze_image(file_path, analysis)
                
        except Exception as e:
            logger.warning("File analysis failed, using defaults",
                          file_path=file_path,
                          error=str(e))
        
        return analysis
    
    async def _analyze_pdf(self, file_path: str, analysis: FileAnalysis) -> FileAnalysis:
        """Analyze PDF file characteristics."""
        
        try:
            import pypdfium2 as pdfium
            
            pdf = pdfium.PdfDocument(file_path)
            analysis.page_count = len(pdf)
            
            # Check if PDF has text layer
            text_content = ""
            for page_num in range(min(3, len(pdf))):  # Check first 3 pages
                page = pdf.get_page(page_num)
                text_content += page.get_textpage().get_text_range()
            
            analysis.has_text_layer = len(text_content.strip()) > 50
            
            if analysis.has_text_layer:
                analysis.recommended_method = "text_extraction"
                analysis.estimated_complexity = "simple"
            else:
                analysis.recommended_method = "ocr"
                analysis.estimated_complexity = "moderate" if analysis.page_count <= 10 else "complex"
            
            pdf.close()
            
        except Exception as e:
            logger.warning("PDF analysis failed", error=str(e))
            analysis.recommended_method = "ocr"
            analysis.estimated_complexity = "moderate"
        
        return analysis
    
    async def _analyze_pptx(self, file_path: str, analysis: FileAnalysis) -> FileAnalysis:
        """Analyze PowerPoint file characteristics."""
        
        try:
            from pptx import Presentation
            
            prs = Presentation(file_path)
            analysis.page_count = len(prs.slides)
            
            # Count images and text boxes
            image_count = 0
            text_boxes = 0
            
            for slide in prs.slides[:3]:  # Check first 3 slides
                for shape in slide.shapes:
                    if hasattr(shape, "image"):
                        image_count += 1
                    if hasattr(shape, "text"):
                        text_boxes += 1
            
            analysis.image_count = image_count
            analysis.has_text_layer = text_boxes > 0
            analysis.recommended_method = "text_extraction"
            analysis.estimated_complexity = "simple" if text_boxes > image_count else "moderate"
            
        except Exception as e:
            logger.warning("PPTX analysis failed", error=str(e))
            analysis.recommended_method = "text_extraction"
            analysis.estimated_complexity = "moderate"
        
        return analysis
    
    async def _analyze_image(self, file_path: str, analysis: FileAnalysis) -> FileAnalysis:
        """Analyze image file characteristics."""
        
        try:
            image = cv2.imread(file_path)
            if image is None:
                raise Exception("Could not load image")
            
            height, width = image.shape[:2]
            
            # Estimate complexity based on image characteristics
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            
            # Calculate contrast and sharpness
            contrast = gray.std()
            laplacian_var = cv2.Laplacian(gray, cv2.CV_64F).var()
            
            if contrast > 50 and laplacian_var > 100:
                analysis.estimated_complexity = "simple"
            elif contrast > 30 or laplacian_var > 50:
                analysis.estimated_complexity = "moderate"
            else:
                analysis.estimated_complexity = "complex"
            
            # Choose OCR method based on image quality
            if self.is_tesseract_available():
                analysis.recommended_method = "tesseract"
            elif self.is_paddle_available():
                analysis.recommended_method = "paddle"
            else:
                analysis.recommended_method = "none"
            
        except Exception as e:
            logger.warning("Image analysis failed", error=str(e))
            analysis.recommended_method = "tesseract"
            analysis.estimated_complexity = "moderate"
        
        return analysis
    
    async def _extract_by_type(
        self,
        file_path: str,
        file_type: str,
        lang_src: str,
        file_analysis: FileAnalysis
    ) -> Tuple[str, float, str]:
        """Extract text based on file type."""
        
        if file_type == "pdf":
            return await self.pdf_extractor.extract(file_path, lang_src, file_analysis)
        elif file_type in ["ppt", "pptx"]:
            return await self.pptx_extractor.extract(file_path, lang_src, file_analysis)
        elif file_type == "image":
            return await self.image_extractor.extract(file_path, lang_src, file_analysis)
        elif file_type in ["txt", "md"]:
            return await self.text_extractor.extract(file_path, lang_src, file_analysis)
        else:
            raise Exception(f"Unsupported file type: {file_type}")
    
    def _assess_text_quality(self, text: str, ocr_confidence: float) -> OCRQualityMetrics:
        """Assess the quality of extracted text."""
        
        if not text.strip():
            return OCRQualityMetrics(
                confidence_score=0.0,
                word_count=0,
                line_count=0,
                character_count=0,
                has_structure=False,
                language_consistency=0.0,
                noise_level=1.0
            )
        
        # Basic metrics
        word_count = len(text.split())
        line_count = len(text.split('\n'))
        char_count = len(text)
        
        # Structure detection
        has_structure = bool(
            '\n\n' in text or  # Paragraphs
            any(char in text for char in ['•', '-', '*', '1.', '2.']) or  # Lists
            any(word in text.lower() for word in ['title', 'chapter', 'section'])  # Headers
        )
        
        # Language consistency (simplified)
        alpha_ratio = sum(c.isalpha() for c in text) / max(char_count, 1)
        
        # Noise level (too many special characters, repeated chars)
        special_char_ratio = sum(not c.isalnum() and c not in ' \n\t.,!?;:' for c in text) / max(char_count, 1)
        repeated_char_ratio = len([c for i, c in enumerate(text) if i > 0 and c == text[i-1] and not c.isspace()]) / max(char_count, 1)
        
        noise_level = min(special_char_ratio + repeated_char_ratio, 1.0)
        
        # Overall confidence combining OCR confidence with quality metrics
        quality_confidence = min(
            alpha_ratio,  # Good alphabet character ratio
            1.0 - noise_level,  # Low noise
            min(word_count / 10, 1.0)  # Reasonable word count
        )
        
        final_confidence = (ocr_confidence * 0.7) + (quality_confidence * 0.3)
        
        return OCRQualityMetrics(
            confidence_score=final_confidence,
            word_count=word_count,
            line_count=line_count,
            character_count=char_count,
            has_structure=has_structure,
            language_consistency=alpha_ratio,
            noise_level=noise_level
        )
    
    async def _upload_text(self, text: str, output_path: str) -> None:
        """Upload extracted text to Supabase storage."""
        
        try:
            text_bytes = text.encode('utf-8')
            
            response = self.supabase.storage.from_("uploads").upload(
                output_path,
                text_bytes,
                {"content-type": "text/plain; charset=utf-8", "upsert": "true"}
            )
            
            logger.debug("Text uploaded successfully",
                        output_path=output_path,
                        size=len(text_bytes))
            
        except Exception as e:
            logger.error("Failed to upload text",
                        output_path=output_path,
                        error=str(e))
            raise
    
    def is_tesseract_available(self) -> bool:
        """Check if Tesseract OCR is available."""
        try:
            import pytesseract
            pytesseract.get_tesseract_version()
            return True
        except Exception:
            return False
    
    def is_paddle_available(self) -> bool:
        """Check if PaddleOCR is available."""
        try:
            import paddleocr
            return True
        except Exception:
            return False
