# ShitakeLearn Infrastructure
terraform {
  required_version = ">= 1.0"
  required_providers {
    upstash = {
      source  = "upstash/upstash"
      version = "~> 1.0"
    }
  }
}

# Variables
variable "upstash_email" {
  description = "Upstash account email"
  type        = string
}

variable "upstash_api_key" {
  description = "Upstash API key"
  type        = string
  sensitive   = true
}

variable "project_name" {
  description = "Project name"
  type        = string
  default     = "shitake-learn"
}

variable "environment" {
  description = "Environment (dev, staging, prod)"
  type        = string
  default     = "dev"
}

# Provider configuration
provider "upstash" {
  email   = var.upstash_email
  api_key = var.upstash_api_key
}

# Upstash Redis Database
resource "upstash_redis_database" "main" {
  database_name = "${var.project_name}-${var.environment}"
  region        = "us-east-1"
  tls           = true
  
  # Cost optimization settings
  eviction = true
  
  tags = {
    Environment = var.environment
    Project     = var.project_name
    Purpose     = "cache-and-queue"
  }
}

# Outputs
output "redis_endpoint" {
  description = "Redis endpoint"
  value       = upstash_redis_database.main.endpoint
  sensitive   = true
}

output "redis_port" {
  description = "Redis port"
  value       = upstash_redis_database.main.port
}

output "redis_password" {
  description = "Redis password"
  value       = upstash_redis_database.main.password
  sensitive   = true
}

# Supabase project (manual setup required)
# Note: Supabase doesn't have official Terraform provider yet
# Set up your project at https://supabase.com/dashboard
output "supabase_setup_instructions" {
  value = <<-EOT
    Manual Supabase Setup Required:
    
    1. Go to https://supabase.com/dashboard
    2. Create new project: ${var.project_name}-${var.environment}
    3. Note down:
       - Project URL
       - Service Role Key (secret)
       - Anon Key (public)
    4. Run migrations: npm run migrate:up
    5. Configure environment variables in your deployment
  EOT
}
