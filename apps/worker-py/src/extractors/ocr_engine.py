"""OCR engine with multiple backends."""

import asyncio
import tempfile
from typing import Tuple, Optional
from pathlib import Path

import cv2
import numpy as np
import structlog
from PIL import Image

from config import Settings, get_tesseract_lang, get_paddle_lang

logger = structlog.get_logger()


class OCREngine:
    """OCR engine with Tesseract and PaddleOCR backends."""
    
    def __init__(self, settings: Settings):
        self.settings = settings
        self._tesseract_available = None
        self._paddle_available = None
        self._paddle_ocr = None
    
    async def extract_from_image(
        self, 
        image: Image.Image, 
        lang_src: str
    ) -> Tuple[str, float]:
        """Extract text from PIL image."""
        
        # Preprocess image
        processed_image = self._preprocess_image(image)
        
        # Try Tesseract first (faster)
        if self.is_tesseract_available():
            try:
                text, confidence = await self._extract_with_tesseract(processed_image, lang_src)
                if self._is_result_acceptable(text, confidence):
                    logger.debug("Tesseract OCR successful",
                               text_length=len(text),
                               confidence=confidence)
                    return text, confidence
            except Exception as e:
                logger.warning("Tesseract OCR failed", error=str(e))
        
        # Fallback to PaddleOCR
        if self.is_paddle_available():
            try:
                text, confidence = await self._extract_with_paddle(processed_image, lang_src)
                logger.debug("PaddleOCR successful",
                           text_length=len(text),
                           confidence=confidence)
                return text, confidence
            except Exception as e:
                logger.warning("PaddleOCR failed", error=str(e))
        
        # No OCR engine available
        raise Exception("No OCR engine available")
    
    def _preprocess_image(self, image: Image.Image) -> np.ndarray:
        """Preprocess image for better OCR results."""
        
        # Convert PIL to OpenCV
        opencv_image = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        
        # Convert to grayscale
        gray = cv2.cvtColor(opencv_image, cv2.COLOR_BGR2GRAY)
        
        # Apply denoising
        denoised = cv2.fastNlMeansDenoising(gray)
        
        # Apply adaptive thresholding
        thresh = cv2.adaptiveThreshold(
            denoised, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 11, 2
        )
        
        # Apply morphological operations to clean up
        kernel = np.ones((1, 1), np.uint8)
        cleaned = cv2.morphologyEx(thresh, cv2.MORPH_CLOSE, kernel)
        
        return cleaned
    
    async def _extract_with_tesseract(
        self, 
        image: np.ndarray, 
        lang_src: str
    ) -> Tuple[str, float]:
        """Extract text using Tesseract OCR."""
        
        import pytesseract
        
        # Configure Tesseract
        lang = get_tesseract_lang(lang_src)
        config = '--oem 3 --psm 6 -c tessedit_char_whitelist=ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,!?;:()[]{}"\'-_+=@#$%^&*<>/\\|~`'
        
        # Extract text
        text = pytesseract.image_to_string(image, lang=lang, config=config)
        
        # Get confidence data
        try:
            data = pytesseract.image_to_data(image, lang=lang, config=config, output_type=pytesseract.Output.DICT)
            confidences = [int(conf) for conf in data['conf'] if int(conf) > 0]
            avg_confidence = sum(confidences) / len(confidences) if confidences else 0
            confidence = avg_confidence / 100.0  # Convert to 0-1 range
        except Exception:
            confidence = 0.8 if text.strip() else 0.0
        
        return text.strip(), confidence
    
    async def _extract_with_paddle(
        self, 
        image: np.ndarray, 
        lang_src: str
    ) -> Tuple[str, float]:
        """Extract text using PaddleOCR."""
        
        if not self._paddle_ocr:
            import paddleocr
            lang = get_paddle_lang(lang_src)
            self._paddle_ocr = paddleocr.PaddleOCR(
                use_angle_cls=True, 
                lang=lang,
                show_log=False,
                use_gpu=False  # Set to True if GPU available
            )
        
        # Run OCR
        results = self._paddle_ocr.ocr(image, cls=True)
        
        if not results or not results[0]:
            return "", 0.0
        
        # Extract text and confidence
        text_parts = []
        confidences = []
        
        for line in results[0]:
            if len(line) >= 2:
                text_part = line[1][0]  # Text
                confidence = line[1][1]  # Confidence
                
                if confidence > 0.3:  # Filter low confidence results
                    text_parts.append(text_part)
                    confidences.append(confidence)
        
        combined_text = '\n'.join(text_parts)
        avg_confidence = sum(confidences) / len(confidences) if confidences else 0.0
        
        return combined_text, avg_confidence
    
    def _is_result_acceptable(self, text: str, confidence: float) -> bool:
        """Check if OCR result is acceptable."""
        
        if not text.strip():
            return False
        
        if confidence < 0.5:
            return False
        
        # Check for reasonable character distribution
        if len(text) > 10:
            alpha_ratio = sum(c.isalpha() for c in text) / len(text)
            if alpha_ratio < 0.3:  # Too few alphabetic characters
                return False
        
        return True
    
    def is_tesseract_available(self) -> bool:
        """Check if Tesseract is available."""
        if self._tesseract_available is None:
            try:
                import pytesseract
                pytesseract.get_tesseract_version()
                self._tesseract_available = True
            except Exception:
                self._tesseract_available = False
        
        return self._tesseract_available
    
    def is_paddle_available(self) -> bool:
        """Check if PaddleOCR is available."""
        if self._paddle_available is None:
            try:
                import paddleocr
                self._paddle_available = True
            except Exception:
                self._paddle_available = False
        
        return self._paddle_available
