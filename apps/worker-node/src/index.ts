#!/usr/bin/env node
import 'dotenv/config';
import { Worker, Queue } from 'bullmq';
import { Redis } from '@upstash/redis';
import { createClient } from '@supabase/supabase-js';
import { 
  QUEUE_NAMES, 
  QUEUE_CONFIG,
  validateEnvironment 
} from '@shitake-learn/shared';
import { logger } from './lib/logger';
import { IngestWorker } from './workers/ingest-worker';
import { CardsWorker } from './workers/cards-worker';
import { HealthServer } from './lib/health-server';

// Validate environment
validateEnvironment();

// Initialize connections
const redis = new Redis({
  url: process.env.UPSTASH_REDIS_URL!,
  token: process.env.UPSTASH_REDIS_TOKEN!,
});

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      persistSession: false,
    },
  }
);

// Initialize workers
const workers: Worker[] = [];
const queues: Queue[] = [];

async function startWorker() {
  try {
    logger.info('Starting ShitakeLearn Node Worker...');

    // Test connections
    await redis.ping();
    logger.info('Redis connection established');

    const { data, error } = await supabase
      .from('feature_flags')
      .select('key')
      .limit(1);
    
    if (error) {
      throw new Error(`Supabase connection failed: ${error.message}`);
    }
    
    logger.info('Supabase connection established');

    // Create queues
    const ingestQueue = new Queue(QUEUE_NAMES.INGEST, {
      connection: {
        host: process.env.UPSTASH_REDIS_URL!.replace('redis://', '').split('@')[1].split(':')[0],
        port: parseInt(process.env.UPSTASH_REDIS_URL!.split(':')[2] || '6379'),
        password: process.env.UPSTASH_REDIS_TOKEN!,
      },
    });

    const cardsQueue = new Queue(QUEUE_NAMES.CARDS, {
      connection: {
        host: process.env.UPSTASH_REDIS_URL!.replace('redis://', '').split('@')[1].split(':')[0],
        port: parseInt(process.env.UPSTASH_REDIS_URL!.split(':')[2] || '6379'),
        password: process.env.UPSTASH_REDIS_TOKEN!,
      },
    });

    queues.push(ingestQueue, cardsQueue);

    // Initialize worker instances
    const ingestWorker = new IngestWorker(supabase, redis);
    const cardsWorker = new CardsWorker(supabase, redis);

    // Create BullMQ workers
    const ingestBullWorker = new Worker(
      QUEUE_NAMES.INGEST,
      async (job) => {
        logger.info(`Processing ingest job ${job.id}`, { 
          uploadId: job.data.upload_id,
          jobData: job.data 
        });
        
        return await ingestWorker.process(job.data);
      },
      {
        connection: {
          host: process.env.UPSTASH_REDIS_URL!.replace('redis://', '').split('@')[1].split(':')[0],
          port: parseInt(process.env.UPSTASH_REDIS_URL!.split(':')[2] || '6379'),
          password: process.env.UPSTASH_REDIS_TOKEN!,
        },
        concurrency: QUEUE_CONFIG.concurrency.node_worker,
        limiter: QUEUE_CONFIG.limiter,
      }
    );

    const cardsBullWorker = new Worker(
      QUEUE_NAMES.CARDS,
      async (job) => {
        logger.info(`Processing cards job ${job.id}`, { 
          uploadId: job.data.upload_id,
          jobData: job.data 
        });
        
        return await cardsWorker.process(job.data);
      },
      {
        connection: {
          host: process.env.UPSTASH_REDIS_URL!.replace('redis://', '').split('@')[1].split(':')[0],
          port: parseInt(process.env.UPSTASH_REDIS_URL!.split(':')[2] || '6379'),
          password: process.env.UPSTASH_REDIS_TOKEN!,
        },
        concurrency: QUEUE_CONFIG.concurrency.node_worker,
        limiter: QUEUE_CONFIG.limiter,
      }
    );

    workers.push(ingestBullWorker, cardsBullWorker);

    // Set up event handlers
    ingestBullWorker.on('completed', (job) => {
      logger.info(`Ingest job ${job.id} completed`, { 
        uploadId: job.data.upload_id,
        result: job.returnvalue 
      });
    });

    ingestBullWorker.on('failed', (job, err) => {
      logger.error(`Ingest job ${job?.id} failed`, { 
        uploadId: job?.data?.upload_id,
        error: err.message,
        stack: err.stack 
      });
    });

    cardsBullWorker.on('completed', (job) => {
      logger.info(`Cards job ${job.id} completed`, { 
        uploadId: job.data.upload_id,
        result: job.returnvalue 
      });
    });

    cardsBullWorker.on('failed', (job, err) => {
      logger.error(`Cards job ${job?.id} failed`, { 
        uploadId: job?.data?.upload_id,
        error: err.message,
        stack: err.stack 
      });
    });

    // Start health server
    const healthServer = new HealthServer(redis, supabase, workers, queues);
    await healthServer.start(parseInt(process.env.HEALTH_PORT || '8080'));

    logger.info('Node worker started successfully', {
      workers: workers.length,
      queues: queues.length,
      healthPort: process.env.HEALTH_PORT || '8080',
    });

    // Graceful shutdown handling
    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught exception', { error: error.message, stack: error.stack });
      shutdown();
    });
    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled rejection', { reason, promise });
    });

  } catch (error) {
    logger.error('Failed to start worker', { error: error instanceof Error ? error.message : String(error) });
    process.exit(1);
  }
}

async function shutdown() {
  logger.info('Graceful shutdown initiated...');

  try {
    // Close workers
    await Promise.all(workers.map(worker => worker.close()));
    logger.info('All workers closed');

    // Close queues
    await Promise.all(queues.map(queue => queue.close()));
    logger.info('All queues closed');

    // Close Redis connection
    // Note: @upstash/redis doesn't have explicit close method
    logger.info('Redis connection closed');

    logger.info('Graceful shutdown completed');
    process.exit(0);
  } catch (error) {
    logger.error('Error during shutdown', { error: error instanceof Error ? error.message : String(error) });
    process.exit(1);
  }
}

// Start the worker
startWorker().catch((error) => {
  logger.error('Startup error', { error: error.message });
  process.exit(1);
});
