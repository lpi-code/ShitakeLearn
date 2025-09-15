"""Plain text file extraction."""

from typing import Tuple
import chardet
import structlog

from config import Settings
from models.responses import FileAnalysis

logger = structlog.get_logger()


class TextExtractor:
    """Extract text from plain text files."""
    
    def __init__(self, settings: Settings):
        self.settings = settings
    
    async def extract(
        self,
        file_path: str,
        lang_src: str,
        file_analysis: FileAnalysis
    ) -> Tuple[str, float, str]:
        """Extract text from plain text file."""
        
        logger.info("Starting text file extraction", file_path=file_path)
        
        try:
            # Try to detect encoding
            with open(file_path, 'rb') as f:
                raw_data = f.read()
            
            detected = chardet.detect(raw_data)
            encoding = detected.get('encoding', 'utf-8')
            confidence_encoding = detected.get('confidence', 0.8)
            
            # Read file with detected encoding
            try:
                with open(file_path, 'r', encoding=encoding) as f:
                    text = f.read()
            except UnicodeDecodeError:
                # Fallback to utf-8 with error handling
                with open(file_path, 'r', encoding='utf-8', errors='replace') as f:
                    text = f.read()
                confidence_encoding = 0.6
            
            if not text.strip():
                raise Exception("File is empty or contains no readable text")
            
            # Calculate confidence based on encoding detection and content
            content_confidence = self._assess_content_quality(text)
            overall_confidence = min(confidence_encoding, content_confidence)
            
            logger.info("Text file extraction successful",
                       text_length=len(text),
                       encoding=encoding,
                       confidence=overall_confidence)
            
            return text, overall_confidence, "direct_text"
            
        except Exception as e:
            logger.error("Text file extraction failed", error=str(e))
            raise
    
    def _assess_content_quality(self, text: str) -> float:
        """Assess the quality of text content."""
        
        if not text.strip():
            return 0.0
        
        # Check character distribution
        printable_ratio = sum(c.isprintable() for c in text) / len(text)
        alpha_ratio = sum(c.isalpha() for c in text) / len(text)
        
        # Reasonable text should have mostly printable characters
        # and a decent amount of alphabetic characters
        if printable_ratio > 0.9 and alpha_ratio > 0.3:
            return 0.95
        elif printable_ratio > 0.8 and alpha_ratio > 0.2:
            return 0.8
        elif printable_ratio > 0.6:
            return 0.6
        else:
            return 0.3
