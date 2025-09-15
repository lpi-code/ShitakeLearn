"""Queue service for processing extraction jobs."""

import asyncio
import json
import time
from typing import Dict, Any, List, Optional

import redis.asyncio as redis
import structlog
from supabase import create_client, Client

from config import Settings
from models.requests import QueueJob
from models.responses import QueueStatus
from services.extraction_service import ExtractionService

logger = structlog.get_logger()


class QueueService:
    """Service for managing and processing extraction job queue."""
    
    def __init__(self, settings: Settings):
        self.settings = settings
        self.redis_client = None
        self.supabase: Client = create_client(
            settings.supabase_url,
            settings.supabase_service_role_key
        )
        self.extraction_service = ExtractionService(settings)
        self.running = False
        self.current_jobs: Dict[str, asyncio.Task] = {}
    
    async def start_consumer(self):
        """Start the queue consumer."""
        
        # Initialize Redis connection
        self.redis_client = redis.from_url(
            self.settings.redis_url,
            password=self.settings.redis_password,
            decode_responses=True,
            retry_on_timeout=True,
            socket_connect_timeout=10,
            socket_keepalive=True,
        )
        
        # Test connection
        await self.redis_client.ping()
        logger.info("Connected to Redis")
        
        self.running = True
        logger.info("Starting queue consumer", 
                   queue_name=self.settings.queue_name,
                   poll_interval=self.settings.queue_poll_interval)
        
        try:
            while self.running:
                await self._process_queue_cycle()
                await asyncio.sleep(self.settings.queue_poll_interval)
        except Exception as e:
            logger.error("Queue consumer error", error=str(e))
            raise
        finally:
            await self.stop()
    
    async def stop(self):
        """Stop the queue consumer and cleanup."""
        
        self.running = False
        logger.info("Stopping queue consumer")
        
        # Wait for current jobs to complete (with timeout)
        if self.current_jobs:
            logger.info(f"Waiting for {len(self.current_jobs)} jobs to complete")
            try:
                await asyncio.wait_for(
                    asyncio.gather(*self.current_jobs.values(), return_exceptions=True),
                    timeout=30
                )
            except asyncio.TimeoutError:
                logger.warning("Timeout waiting for jobs to complete, cancelling")
                for task in self.current_jobs.values():
                    task.cancel()
        
        # Close Redis connection
        if self.redis_client:
            await self.redis_client.close()
        
        logger.info("Queue consumer stopped")
    
    async def _process_queue_cycle(self):
        """Process one cycle of queue jobs."""
        
        try:
            # Check if we're at max concurrency
            if len(self.current_jobs) >= self.settings.max_concurrent_jobs:
                # Clean up completed jobs
                completed_jobs = [
                    job_id for job_id, task in self.current_jobs.items()
                    if task.done()
                ]
                for job_id in completed_jobs:
                    del self.current_jobs[job_id]
                
                # Still at max capacity
                if len(self.current_jobs) >= self.settings.max_concurrent_jobs:
                    return
            
            # Get next job from queue
            job_data = await self._dequeue_job()
            if not job_data:
                return
            
            # Start processing job
            job_id = job_data.get('upload_id', f'job_{int(time.time())}')
            task = asyncio.create_task(self._process_job(job_data))
            self.current_jobs[job_id] = task
            
            logger.info("Started processing job", job_id=job_id)
            
        except Exception as e:
            logger.error("Error in queue cycle", error=str(e))
    
    async def _dequeue_job(self) -> Optional[Dict[str, Any]]:
        """Get the next job from the queue."""
        
        try:
            # Use BLPOP for blocking pop with timeout
            result = await self.redis_client.blpop(
                [self.settings.queue_name],
                timeout=1
            )
            
            if not result:
                return None
            
            _, job_data_str = result
            job_data = json.loads(job_data_str)
            
            logger.debug("Dequeued job", job_data=job_data)
            return job_data
            
        except Exception as e:
            logger.error("Failed to dequeue job", error=str(e))
            return None
    
    async def _process_job(self, job_data: Dict[str, Any]):
        """Process a single extraction job."""
        
        job = QueueJob(**job_data)
        start_time = time.time()
        
        logger.info("Processing extraction job",
                   upload_id=job.upload_id,
                   content_type=job.content_type,
                   source_path=job.source_file_path)
        
        try:
            # Update status to extracting
            await self._update_upload_status(job.upload_id, 'extracting', 
                                           'Starting text extraction')
            
            # Perform extraction
            result = await self.extraction_service.extract_text(
                source_path=job.source_file_path,
                output_path=job.output_path,
                content_type=job.content_type,
                lang_src=job.lang_src,
                upload_id=job.upload_id
            )
            
            processing_time = int((time.time() - start_time) * 1000)
            
            if result.success:
                # Update status to chunking (ready for next stage)
                await self._update_upload_status(
                    job.upload_id, 
                    'chunking',
                    f'Text extraction completed ({result.word_count} words)',
                    stats={
                        'extraction_result': result.dict(),
                        'processing_time_ms': processing_time
                    }
                )
                
                # Enqueue for cards generation (Node worker)
                await self._enqueue_cards_job(job, result)
                
                logger.info("Extraction job completed successfully",
                           upload_id=job.upload_id,
                           text_length=result.text_length,
                           confidence=result.confidence,
                           processing_time=processing_time)
            else:
                # Update status to error
                await self._update_upload_status(
                    job.upload_id, 
                    'error',
                    f'Text extraction failed: {result.error}',
                    error_message=result.error
                )
                
                logger.error("Extraction job failed",
                           upload_id=job.upload_id,
                           error=result.error,
                           processing_time=processing_time)
        
        except Exception as e:
            processing_time = int((time.time() - start_time) * 1000)
            error_msg = str(e)
            
            # Update status to error
            await self._update_upload_status(
                job.upload_id,
                'error', 
                f'Extraction failed: {error_msg}',
                error_message=error_msg
            )
            
            logger.error("Extraction job exception",
                        upload_id=job.upload_id,
                        error=error_msg,
                        processing_time=processing_time)
    
    async def _update_upload_status(
        self,
        upload_id: str,
        status: str,
        message: str,
        error_message: Optional[str] = None,
        stats: Optional[Dict[str, Any]] = None
    ):
        """Update upload status in Supabase."""
        
        try:
            await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: self.supabase.rpc('update_upload_status', {
                    'p_upload_id': upload_id,
                    'p_status': status,
                    'p_message': message,
                    'p_error_message': error_message,
                    'p_stats': stats or {}
                }).execute()
            )
        except Exception as e:
            logger.error("Failed to update upload status",
                        upload_id=upload_id,
                        error=str(e))
    
    async def _enqueue_cards_job(self, extract_job: QueueJob, result):
        """Enqueue job for cards generation (Node worker)."""
        
        try:
            cards_job = {
                'upload_id': extract_job.upload_id,
                'extracted_text_path': result.extracted_text_path,
                'lang_src': extract_job.lang_src,
                'lang_tgt': extract_job.lang_src,  # This should come from upload record
                'subject': None,  # This should come from upload record
                'model_version': 'default'
            }
            
            await self.redis_client.rpush(
                'jobs:cards',
                json.dumps(cards_job)
            )
            
            logger.info("Enqueued cards generation job",
                       upload_id=extract_job.upload_id)
            
        except Exception as e:
            logger.error("Failed to enqueue cards job",
                        upload_id=extract_job.upload_id,
                        error=str(e))
    
    async def get_status(self) -> QueueStatus:
        """Get current queue status."""
        
        try:
            queue_length = await self.redis_client.llen(self.settings.queue_name)
            
            return QueueStatus(
                queue_name=self.settings.queue_name,
                pending_jobs=queue_length,
                processing_jobs=len(self.current_jobs),
                failed_jobs=0,  # Could implement tracking
                completed_jobs=0,  # Could implement tracking
                last_processed=None  # Could implement tracking
            )
        except Exception as e:
            logger.error("Failed to get queue status", error=str(e))
            return QueueStatus(
                queue_name=self.settings.queue_name,
                pending_jobs=-1,
                processing_jobs=len(self.current_jobs),
                failed_jobs=0,
                completed_jobs=0
            )
    
    async def process_pending_jobs(self) -> int:
        """Manually process pending jobs (for testing)."""
        
        processed = 0
        while True:
            job_data = await self._dequeue_job()
            if not job_data:
                break
            
            await self._process_job(job_data)
            processed += 1
        
        return processed
    
    async def check_redis(self) -> bool:
        """Check Redis connection."""
        try:
            if not self.redis_client:
                return False
            await self.redis_client.ping()
            return True
        except Exception:
            return False
    
    async def check_supabase(self) -> bool:
        """Check Supabase connection."""
        try:
            response = await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: self.supabase.table('feature_flags').select('key').limit(1).execute()
            )
            return True
        except Exception:
            return False
