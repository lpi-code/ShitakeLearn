#!/bin/bash
set -e

echo "🍄 ShitakeLearn Simple Setup"
echo "============================"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}📋 Setting up basic development environment...${NC}"

# Create .env files with simple defaults
echo -e "${BLUE}📝 Creating environment files...${NC}"

# Web app .env
cat > apps/web/.env.local << EOF
# Next.js Configuration
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_APP_VERSION=1.0.0

# For development, you'll need to set up Supabase manually
# Go to https://supabase.com/dashboard and create a project
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

# For development, you'll need to set up Upstash Redis
# Go to https://upstash.com and create a Redis database
UPSTASH_REDIS_URL=your-upstash-redis-url
UPSTASH_REDIS_TOKEN=your-upstash-redis-token

# Optional: Add your LLM API keys
# OPENAI_API_KEY=your-openai-api-key
# ANTHROPIC_API_KEY=your-anthropic-api-key

# Development
NODE_ENV=development
EOF

# Node worker .env
cat > apps/worker-node/.env << EOF
# Node Worker Configuration
NODE_ENV=development
LOG_LEVEL=info
APP_VERSION=1.0.0
HEALTH_PORT=8080

# Supabase Configuration (same as web app)
SUPABASE_URL=your-supabase-url
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

# Upstash Redis Configuration (same as web app)
UPSTASH_REDIS_URL=your-upstash-redis-url
UPSTASH_REDIS_TOKEN=your-upstash-redis-token

# Optional: LLM API keys
# OPENAI_API_KEY=your-openai-api-key
# ANTHROPIC_API_KEY=your-anthropic-api-key
# OLLAMA_ENDPOINT=http://localhost:11434
EOF

# Python worker .env
cat > apps/worker-py/.env << EOF
# Python Worker Configuration
APP_NAME=shitake-learn-python-worker
APP_VERSION=1.0.0
ENVIRONMENT=development

# Server Configuration
HOST=0.0.0.0
PORT=8000

# Logging
LOG_LEVEL=INFO

# Supabase Configuration (same as above)
SUPABASE_URL=your-supabase-url
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

# Redis Configuration (same as above)
UPSTASH_REDIS_URL=your-upstash-redis-url
UPSTASH_REDIS_TOKEN=your-upstash-redis-token

# Processing Configuration
MAX_CONCURRENT_JOBS=2
TEMP_DIR=/tmp/shitake-worker
EOF

echo -e "${GREEN}✅ Environment files created!${NC}"

# Install dependencies
echo -e "${BLUE}📦 Installing dependencies...${NC}"
npm install

# Build shared package
echo -e "${BLUE}🔨 Building shared package...${NC}"
npm run build --workspace=packages/shared

echo -e "${GREEN}✅ Setup complete!${NC}"
echo ""
echo -e "${YELLOW}⚠️  IMPORTANT: Next Steps${NC}"
echo ""
echo "1. Set up external services:"
echo "   - Create Supabase project: https://supabase.com/dashboard"
echo "   - Create Upstash Redis: https://upstash.com"
echo "   - Get OpenAI API key: https://platform.openai.com"
echo ""
echo "2. Update environment files with real credentials:"
echo "   - apps/web/.env.local"
echo "   - apps/worker-node/.env"
echo "   - apps/worker-py/.env"
echo ""
echo "3. Start development:"
echo "   npm run dev"
echo ""
echo "4. Optional: Start basic services with Docker:"
echo "   docker-compose -f docker-compose.simple.yml up -d"
echo ""
echo -e "${GREEN}🚀 Ready to code!${NC}"
