# 📚 ShitakeLearn Documentation

Welcome to the ShitakeLearn documentation! This directory contains comprehensive guides for developers, operators, and users.

## 📖 Documentation Index

### 🚀 Getting Started
- **[Quick Start Guide](../README.md#quick-start)** - Get up and running in 5 minutes
- **[Installation Guide](installation.md)** - Detailed setup instructions
- **[Configuration Guide](configuration.md)** - Environment and feature configuration

### 🏗️ Architecture & Design
- **[System Architecture](architecture.md)** - Complete system design with Mermaid diagrams
- **[Database Schema](database.md)** - Data model and relationships
- **[Queue System](queues.md)** - Job processing and workflow
- **[Security Model](security.md)** - Authentication, authorization, and data protection

### 🚀 Deployment & Operations
- **[Deployment Guide](deployment.md)** - Production deployment strategies
- **[Monitoring Guide](monitoring.md)** - Observability and alerting
- **[Scaling Guide](scaling.md)** - Performance optimization and scaling
- **[Troubleshooting](troubleshooting.md)** - Common issues and solutions

### 🔌 API & Integration
- **[API Documentation](api.md)** - Complete REST API reference
- **[SDK Documentation](sdk.md)** - Client libraries and examples
- **[Webhook Guide](webhooks.md)** - Event notifications and integrations

### 🧪 Development
- **[Development Guide](development.md)** - Local development setup
- **[Testing Guide](testing.md)** - Unit, integration, and E2E testing
- **[Contributing Guide](contributing.md)** - How to contribute to the project

### 🎯 Features & Usage
- **[User Guide](user-guide.md)** - How to use the application
- **[Feature Flags](feature-flags.md)** - Configuration and A/B testing
- **[Language Support](languages.md)** - Supported languages and OCR setup

## 🔍 Quick Navigation

### For Developers
1. [Development Setup](development.md) - Start coding
2. [Architecture Overview](architecture.md) - Understand the system
3. [API Reference](api.md) - Integrate with the API
4. [Testing Guide](testing.md) - Write and run tests

### For DevOps/SRE
1. [Deployment Guide](deployment.md) - Deploy to production
2. [Monitoring Setup](monitoring.md) - Observability and alerts
3. [Scaling Guide](scaling.md) - Handle growth
4. [Troubleshooting](troubleshooting.md) - Fix issues

### For Product/Business
1. [User Guide](user-guide.md) - Feature walkthrough
2. [Cost Analysis](cost-analysis.md) - Understand pricing
3. [Performance Metrics](performance.md) - System capabilities
4. [Roadmap](roadmap.md) - Future features

## 🛠️ Tools & Utilities

### Development Tools
```bash
# Start development environment
npm run dev

# Run tests
npm test
npm run test:e2e

# Build for production
npm run build

# Database operations
npm run migrate:up
npm run migrate:reset
```

### Monitoring Tools
```bash
# Health checks
curl http://localhost:3000/api/health
curl http://localhost:8080/health
curl http://localhost:8000/health

# Queue monitoring
redis-cli -u $UPSTASH_REDIS_URL llen jobs:extract
redis-cli -u $UPSTASH_REDIS_URL llen jobs:cards

# Database queries
psql $DATABASE_URL -c "SELECT COUNT(*) FROM uploads WHERE status = 'done';"
```

### Debugging Tools
```bash
# View logs
docker-compose logs -f worker-node
docker-compose logs -f worker-python

# Debug Redis
redis-cli -u $UPSTASH_REDIS_URL monitor

# Debug database
psql $DATABASE_URL -c "SELECT * FROM events WHERE level = 'error' ORDER BY ts DESC LIMIT 10;"
```

## 📋 Checklists

### Development Checklist
- [ ] Environment variables configured
- [ ] Dependencies installed (`npm install`)
- [ ] Shared package built (`npm run build --workspace=packages/shared`)
- [ ] Database migrated (`npm run migrate:up`)
- [ ] Services started (`npm run dev`)
- [ ] Health checks passing

### Deployment Checklist
- [ ] Production environment variables set
- [ ] Database migrations applied
- [ ] Feature flags configured
- [ ] SSL certificates configured
- [ ] Monitoring and alerting set up
- [ ] Backup strategy implemented
- [ ] Load testing completed
- [ ] Security scan passed

### Troubleshooting Checklist
- [ ] Check service health endpoints
- [ ] Verify environment variables
- [ ] Check Redis queue status
- [ ] Review recent error logs
- [ ] Validate API connectivity
- [ ] Test file upload/download
- [ ] Verify LLM API access

## 🆘 Getting Help

### Community Support
- **GitHub Issues**: [Report bugs or request features](https://github.com/your-org/shitake-learn-web/issues)
- **GitHub Discussions**: [Ask questions and share ideas](https://github.com/your-org/shitake-learn-web/discussions)
- **Discord**: [Join our community](https://discord.gg/shitake-learn)

### Professional Support
- **Email**: support@shitakelearn.com
- **Documentation**: This repository
- **Consulting**: Available for enterprise deployments

### Contributing
We welcome contributions! Please read our [Contributing Guide](contributing.md) for details on:
- Code style and standards
- Pull request process
- Issue reporting guidelines
- Community guidelines

## 📝 Documentation Standards

This documentation follows these principles:
- **Clear**: Easy to understand for all skill levels
- **Complete**: Covers all features and use cases
- **Current**: Kept up-to-date with code changes
- **Practical**: Includes working examples and code snippets
- **Visual**: Uses diagrams and flowcharts where helpful

### Contributing to Documentation
- Use clear, concise language
- Include code examples
- Add Mermaid diagrams for complex concepts
- Test all code snippets
- Update the index when adding new docs

---

**Happy building with ShitakeLearn! 🍄✨**
