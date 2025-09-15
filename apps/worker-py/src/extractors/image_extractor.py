"""Image OCR text extraction."""

from typing import Tuple
import structlog
from PIL import Image

from config import Settings
from models.responses import FileAnalysis
from .ocr_engine import OCREngine

logger = structlog.get_logger()


class ImageExtractor:
    """Extract text from images using OCR."""
    
    def __init__(self, settings: Settings):
        self.settings = settings
        self.ocr_engine = OCREngine(settings)
    
    async def extract(
        self,
        file_path: str,
        lang_src: str,
        file_analysis: FileAnalysis
    ) -> Tuple[str, float, str]:
        """Extract text from image file."""
        
        logger.info("Starting image OCR extraction", 
                   file_path=file_path,
                   lang_src=lang_src,
                   complexity=file_analysis.estimated_complexity)
        
        try:
            # Load image
            image = Image.open(file_path)
            
            # Convert to RGB if necessary
            if image.mode != 'RGB':
                image = image.convert('RGB')
            
            # Extract text using OCR
            text, confidence = await self.ocr_engine.extract_from_image(image, lang_src)
            
            if not text.strip():
                raise Exception("No text found in image")
            
            method = "tesseract" if self.ocr_engine.is_tesseract_available() else "paddle"
            
            logger.info("Image OCR extraction successful",
                       text_length=len(text),
                       confidence=confidence,
                       method=method)
            
            return text, confidence, f"image_{method}"
            
        except Exception as e:
            logger.error("Image OCR extraction failed", error=str(e))
            raise
