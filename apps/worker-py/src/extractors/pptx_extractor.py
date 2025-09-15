"""PowerPoint presentation text extraction."""

from typing import Tuple
import structlog
from pptx import Presentation

from config import Settings
from models.responses import FileAnalysis

logger = structlog.get_logger()


class PPTXExtractor:
    """Extract text from PowerPoint presentations."""
    
    def __init__(self, settings: Settings):
        self.settings = settings
    
    async def extract(
        self,
        file_path: str,
        lang_src: str,
        file_analysis: FileAnalysis
    ) -> Tuple[str, float, str]:
        """Extract text from PowerPoint file."""
        
        logger.info("Starting PPTX extraction", file_path=file_path)
        
        try:
            prs = Presentation(file_path)
            slides_text = []
            
            for i, slide in enumerate(prs.slides):
                slide_text_parts = []
                
                # Extract text from all shapes
                for shape in slide.shapes:
                    if hasattr(shape, "text") and shape.text.strip():
                        slide_text_parts.append(shape.text.strip())
                    
                    # Extract text from tables
                    if shape.has_table:
                        table_text = []
                        for row in shape.table.rows:
                            row_text = []
                            for cell in row.cells:
                                if cell.text.strip():
                                    row_text.append(cell.text.strip())
                            if row_text:
                                table_text.append(" | ".join(row_text))
                        if table_text:
                            slide_text_parts.append("\n".join(table_text))
                
                if slide_text_parts:
                    slide_text = f"--- Slide {i + 1} ---\n" + "\n\n".join(slide_text_parts)
                    slides_text.append(slide_text)
            
            if not slides_text:
                raise Exception("No text found in presentation")
            
            combined_text = "\n\n".join(slides_text)
            confidence = self._calculate_confidence(combined_text)
            
            logger.info("PPTX extraction successful",
                       slides_processed=len(slides_text),
                       text_length=len(combined_text))
            
            return combined_text, confidence, "pptx_text"
            
        except Exception as e:
            logger.error("PPTX extraction failed", error=str(e))
            raise
    
    def _calculate_confidence(self, text: str) -> float:
        """Calculate confidence score for extracted text."""
        
        if not text.strip():
            return 0.0
        
        # PowerPoint text extraction is usually reliable
        word_count = len(text.split())
        
        if word_count < 5:
            return 0.5
        elif word_count < 20:
            return 0.8
        else:
            return 0.95
