"""PDF text extraction with OCR fallback."""

import io
import tempfile
from typing import Tuple, List
from pathlib import Path

import structlog
from PIL import Image
import pypdfium2 as pdfium
from pdfminer.high_level import extract_text
from pdfminer.layout import LAParams

from config import Settings, get_tesseract_lang, get_paddle_lang
from models.responses import FileAnalysis
from .ocr_engine import OCREngine

logger = structlog.get_logger()


class PDFExtractor:
    """Extract text from PDF files with OCR fallback."""
    
    def __init__(self, settings: Settings):
        self.settings = settings
        self.ocr_engine = OCREngine(settings)
    
    async def extract(
        self,
        file_path: str,
        lang_src: str,
        file_analysis: FileAnalysis
    ) -> Tuple[str, float, str]:
        """Extract text from PDF file."""
        
        logger.info("Starting PDF extraction", 
                   file_path=file_path,
                   lang_src=lang_src,
                   has_text_layer=file_analysis.has_text_layer)
        
        # Try text extraction first if PDF has text layer
        if file_analysis.has_text_layer:
            try:
                text, confidence = await self._extract_text_layer(file_path)
                if self._is_text_quality_sufficient(text):
                    logger.info("PDF text extraction successful",
                               text_length=len(text),
                               confidence=confidence)
                    return text, confidence, "pdf_text"
                else:
                    logger.info("PDF text quality insufficient, falling back to OCR")
            except Exception as e:
                logger.warning("PDF text extraction failed, falling back to OCR",
                              error=str(e))
        
        # Fall back to OCR
        try:
            text, confidence = await self._extract_with_ocr(file_path, lang_src)
            logger.info("PDF OCR extraction successful",
                       text_length=len(text),
                       confidence=confidence)
            return text, confidence, "pdf_ocr"
        except Exception as e:
            logger.error("PDF OCR extraction failed", error=str(e))
            raise
    
    async def _extract_text_layer(self, file_path: str) -> Tuple[str, float]:
        """Extract text from PDF text layer using pdfminer."""
        
        try:
            # Use pdfminer for more accurate text extraction
            laparams = LAParams(
                all_texts=True,
                detect_vertical=True,
                word_margin=0.1,
                char_margin=2.0,
                line_margin=0.5,
                boxes_flow=0.5
            )
            
            text = extract_text(file_path, laparams=laparams)
            
            if not text.strip():
                raise Exception("No text found in PDF")
            
            # Confidence based on text characteristics
            confidence = self._calculate_text_confidence(text)
            
            return text.strip(), confidence
            
        except Exception as e:
            logger.warning("pdfminer extraction failed, trying pypdfium2", error=str(e))
            
            # Fallback to pypdfium2
            try:
                pdf = pdfium.PdfDocument(file_path)
                pages_text = []
                
                for page_num in range(len(pdf)):
                    page = pdf.get_page(page_num)
                    textpage = page.get_textpage()
                    page_text = textpage.get_text_range()
                    
                    if page_text.strip():
                        pages_text.append(page_text)
                
                pdf.close()
                
                if not pages_text:
                    raise Exception("No text found in PDF")
                
                combined_text = '\n\n'.join(pages_text)
                confidence = self._calculate_text_confidence(combined_text)
                
                return combined_text, confidence
                
            except Exception as e2:
                logger.error("pypdfium2 extraction also failed", error=str(e2))
                raise Exception(f"Text layer extraction failed: {str(e2)}")
    
    async def _extract_with_ocr(self, file_path: str, lang_src: str) -> Tuple[str, float]:
        """Extract text using OCR on PDF pages."""
        
        try:
            # Convert PDF pages to images
            images = await self._pdf_to_images(file_path)
            
            if not images:
                raise Exception("No pages could be converted to images")
            
            # OCR each page
            pages_text = []
            total_confidence = 0.0
            
            for i, image in enumerate(images):
                try:
                    page_text, page_confidence = await self.ocr_engine.extract_from_image(
                        image, lang_src
                    )
                    
                    if page_text.strip():
                        pages_text.append(page_text)
                        total_confidence += page_confidence
                    
                    logger.debug("PDF page OCR completed",
                               page=i + 1,
                               text_length=len(page_text),
                               confidence=page_confidence)
                    
                except Exception as e:
                    logger.warning("OCR failed for PDF page",
                                  page=i + 1,
                                  error=str(e))
                    continue
            
            if not pages_text:
                raise Exception("No text could be extracted from any page")
            
            combined_text = '\n\n'.join(pages_text)
            average_confidence = total_confidence / len(pages_text)
            
            return combined_text, average_confidence
            
        except Exception as e:
            logger.error("PDF OCR extraction failed", error=str(e))
            raise
    
    async def _pdf_to_images(self, file_path: str) -> List[Image.Image]:
        """Convert PDF pages to images for OCR."""
        
        images = []
        
        try:
            pdf = pdfium.PdfDocument(file_path)
            
            # Limit number of pages to process (cost control)
            max_pages = min(len(pdf), 50)
            
            for page_num in range(max_pages):
                try:
                    page = pdf.get_page(page_num)
                    
                    # Render page to image with high DPI for better OCR
                    bitmap = page.render(
                        scale=self.settings.image_dpi / 72.0,  # Convert DPI to scale
                        rotation=0
                    )
                    
                    # Convert to PIL Image
                    pil_image = bitmap.to_pil()
                    images.append(pil_image)
                    
                    logger.debug("PDF page rendered",
                               page=page_num + 1,
                               size=pil_image.size)
                    
                except Exception as e:
                    logger.warning("Failed to render PDF page",
                                  page=page_num + 1,
                                  error=str(e))
                    continue
            
            pdf.close()
            
        except Exception as e:
            logger.error("Failed to convert PDF to images", error=str(e))
            raise
        
        return images
    
    def _calculate_text_confidence(self, text: str) -> float:
        """Calculate confidence score for extracted text."""
        
        if not text.strip():
            return 0.0
        
        # Basic quality metrics
        word_count = len(text.split())
        char_count = len(text)
        
        # Check for reasonable word/character ratio
        if word_count == 0:
            return 0.0
        
        avg_word_length = char_count / word_count
        
        # Reasonable average word length (2-15 characters)
        if avg_word_length < 2 or avg_word_length > 15:
            length_score = 0.3
        else:
            length_score = 1.0
        
        # Check for alphabet characters
        alpha_ratio = sum(c.isalpha() for c in text) / char_count
        
        # Check for sentence structure
        sentence_endings = text.count('.') + text.count('!') + text.count('?')
        sentence_score = min(sentence_endings / max(word_count // 10, 1), 1.0)
        
        # Combine metrics
        confidence = (length_score * 0.3) + (alpha_ratio * 0.5) + (sentence_score * 0.2)
        
        return min(confidence, 1.0)
    
    def _is_text_quality_sufficient(self, text: str) -> bool:
        """Check if extracted text quality is sufficient."""
        
        if not text.strip():
            return False
        
        # Minimum length threshold
        if len(text) < self.settings.pdf_ocr_threshold:
            return False
        
        # Check for reasonable character distribution
        alpha_ratio = sum(c.isalpha() for c in text) / len(text)
        if alpha_ratio < 0.5:  # Less than 50% alphabetic characters
            return False
        
        # Check for reasonable word count
        word_count = len(text.split())
        if word_count < 10:
            return False
        
        return True
