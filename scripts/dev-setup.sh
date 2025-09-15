#!/bin/bash
set -e

echo "🍄 ShitakeLearn Development Setup"
echo "=================================="

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Check if Docker is installed
if ! command -v docker &> /dev/null; then
    echo -e "${RED}❌ Docker is not installed. Please install Docker first.${NC}"
    exit 1
fi

# Check if Docker Compose is installed
if ! command -v docker-compose &> /dev/null; then
    echo -e "${RED}❌ Docker Compose is not installed. Please install Docker Compose first.${NC}"
    exit 1
fi

echo -e "${BLUE}📋 Setting up environment files...${NC}"

# Create .env files if they don't exist
if [ ! -f "apps/web/.env.local" ]; then
    cp apps/web/.env.example apps/web/.env.local
    echo -e "${YELLOW}⚠️  Created apps/web/.env.local - please update with your credentials${NC}"
fi

if [ ! -f "apps/worker-node/.env" ]; then
    cp apps/worker-node/.env.example apps/worker-node/.env
    echo -e "${YELLOW}⚠️  Created apps/worker-node/.env - please update with your credentials${NC}"
fi

if [ ! -f "apps/worker-py/.env" ]; then
    cp apps/worker-py/.env.example apps/worker-py/.env
    echo -e "${YELLOW}⚠️  Created apps/worker-py/.env - please update with your credentials${NC}"
fi

# Install dependencies
echo -e "${BLUE}📦 Installing dependencies...${NC}"
npm install

# Build shared package
echo -e "${BLUE}🔨 Building shared package...${NC}"
npm run build --workspace=@shitake-learn/shared

# Pull required Docker images
echo -e "${BLUE}🐳 Pulling Docker images...${NC}"
docker-compose -f docker-compose.dev.yml pull

# Start services
echo -e "${BLUE}🚀 Starting development environment...${NC}"
docker-compose -f docker-compose.dev.yml up -d redis supabase

# Wait for services to be ready
echo -e "${BLUE}⏳ Waiting for services to be ready...${NC}"
sleep 10

# Run database migrations
echo -e "${BLUE}📊 Running database migrations...${NC}"
npm run migrate:up

echo -e "${GREEN}✅ Development environment setup complete!${NC}"
echo ""
echo "🌐 Services available at:"
echo "  - Web App: http://localhost:3000"
echo "  - Supabase Studio: http://localhost:54323"
echo "  - Node Worker Health: http://localhost:8080/health"
echo "  - Python Worker Health: http://localhost:8000/health"
echo "  - Redis: localhost:6379"
echo ""
echo "📚 Next steps:"
echo "  1. Update environment files with your API keys"
echo "  2. Run: npm run dev"
echo "  3. Open http://localhost:3000 in your browser"
echo ""
echo "🛑 To stop all services: docker-compose -f docker-compose.dev.yml down"
