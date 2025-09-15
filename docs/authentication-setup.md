# 🔐 Authentication Setup Guide

The "Unauthorized" error occurs because the application requires proper Supabase authentication setup. Here's how to fix it:

## 🚀 Quick Fix for Testing

### 1. Set up Supabase Project

1. **Go to [Supabase Dashboard](https://supabase.com/dashboard)**
2. **Create New Project**:
   - Project name: `shitake-learn-dev`
   - Database password: Choose a strong password
   - Region: Choose closest to you

3. **Get API Keys**:
   - Go to **Settings** → **API**
   - Copy these values:
     - **Project URL** (e.g., `https://abcdefgh.supabase.co`)
     - **Anon key** (public key, starts with `eyJ...`)
     - **Service role key** (secret key, starts with `eyJ...`)

### 2. Set up Upstash Redis

1. **Go to [Upstash Console](https://console.upstash.com)**
2. **Create Redis Database**:
   - Name: `shitake-learn-dev`
   - Region: Choose closest to you
   - Type: Regional (free tier)

3. **Get Connection Details**:
   - Copy **Endpoint** (e.g., `redis://abc-123.upstash.io:6379`)
   - Copy **Password/Token**

### 3. Configure Environment Variables

Create `apps/web/.env.local`:
```env
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...your-anon-key...
SUPABASE_SERVICE_ROLE_KEY=eyJ...your-service-role-key...

# Upstash Redis Configuration  
UPSTASH_REDIS_URL=redis://your-redis-endpoint:6379
UPSTASH_REDIS_TOKEN=your-redis-password

# App Configuration
NEXT_PUBLIC_APP_URL=http://localhost:3000
NODE_ENV=development
```

### 4. Run Database Migrations

```bash
# Install Supabase CLI
npm install -g supabase

# Login to Supabase
supabase login

# Link to your project
supabase link --project-ref your-project-id

# Run migrations
supabase db push
```

Or manually run the SQL:
```sql
-- Copy the contents of supabase/migrations/20240101000000_initial_schema.sql
-- and run it in your Supabase SQL editor
```

### 5. Test Authentication

```bash
# Start the development server
npm run dev

# Open http://localhost:3000
# Try to sign up with an email
# Check your email for confirmation link
```

## 🔧 Troubleshooting Authentication

### Issue: "No authentication code provided"

**Cause**: OAuth callback isn't working properly.

**Solution**:
1. Check Supabase project settings → Authentication → URL Configuration
2. Add these URLs to **Redirect URLs**:
   - `http://localhost:3000/auth/callback`
   - `http://localhost:3000`

### Issue: "Unauthorized" on API calls

**Cause**: User not signed in or session expired.

**Solution**:
```javascript
// Check auth status in browser console
const { data: { session } } = await window.supabase.auth.getSession();
console.log('Current session:', session);

// If no session, sign in first
if (!session) {
  await window.supabase.auth.signInWithPassword({
    email: 'test@example.com',
    password: 'testpassword123'
  });
}
```

### Issue: CORS errors

**Cause**: Supabase URL configuration.

**Solution**:
1. In Supabase Dashboard → Settings → API
2. Check **Site URL** is set to `http://localhost:3000`
3. Add `http://localhost:3000` to **Additional Redirect URLs**

## 🧪 Testing Without Full Setup

If you want to test the UI without setting up all services:

### 1. Mock Authentication
```typescript
// Add to apps/web/src/components/providers.tsx for testing
const MOCK_USER = {
  id: 'test-user-123',
  email: 'test@example.com',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString()
};

// In development, use mock user
const [user, setUser] = useState<User | null>(
  process.env.NODE_ENV === 'development' ? MOCK_USER as User : null
);
```

### 2. Mock API Responses
```typescript
// Add to upload wizard for testing
const handleSubmit = async (data: UploadForm) => {
  if (process.env.NODE_ENV === 'development') {
    // Mock successful upload
    addToast({
      title: 'Upload successful (mock)!',
      description: 'This is a mock response for testing.',
    });
    
    // Simulate processing with mock upload ID
    onUploadStart('mock-upload-123');
    return;
  }
  
  // ... rest of real implementation
};
```

### 3. Test UI Components

```bash
# Start just the web app
cd apps/web
npm run dev

# Test components in isolation:
# - Upload wizard (will show mock responses)
# - Processing status (with mock data)
# - History view (with sample data)
```

## 🔑 Authentication Flow Diagram

```mermaid
sequenceDiagram
    participant U as User
    participant UI as Next.js App
    participant SB as Supabase Auth
    participant DB as Database

    U->>UI: Click "Sign In"
    UI->>SB: signInWithPassword()
    SB->>DB: Validate credentials
    DB->>SB: Return user data
    SB->>UI: Return session + JWT
    UI->>UI: Store session in cookies
    UI->>U: Redirect to dashboard

    Note over UI,SB: For OAuth (GitHub, Google, etc.)
    U->>UI: Click "Sign in with GitHub"
    UI->>SB: signInWithOAuth()
    SB->>GitHub: Redirect to OAuth
    GitHub->>SB: Return auth code
    SB->>UI: Redirect to /auth/callback?code=...
    UI->>SB: exchangeCodeForSession(code)
    SB->>UI: Return session
    UI->>U: Redirect to dashboard
```

## 🛠️ Production Authentication Setup

### 1. Configure OAuth Providers

In Supabase Dashboard → Authentication → Providers:

**GitHub OAuth**:
```
Client ID: your-github-client-id
Client Secret: your-github-client-secret
Redirect URL: https://your-project.supabase.co/auth/v1/callback
```

**Google OAuth**:
```
Client ID: your-google-client-id.googleusercontent.com
Client Secret: your-google-client-secret
```

### 2. Email Configuration

In Supabase Dashboard → Authentication → Email Templates:
- Customize confirmation email
- Set up SMTP (optional, uses Supabase's by default)

### 3. Security Settings

```sql
-- Enable RLS on all tables (already done in migrations)
ALTER TABLE uploads ENABLE ROW LEVEL SECURITY;

-- Create policies for user data access
CREATE POLICY "Users can only see own uploads" 
ON uploads FOR ALL 
USING (auth.uid() = user_id);
```

## 📝 Environment Variables Reference

### Required for Authentication
```env
# Public keys (safe to expose in frontend)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...

# Secret keys (server-side only)
SUPABASE_SERVICE_ROLE_KEY=eyJ...
```

### Optional for Enhanced Features
```env
# LLM API Keys
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...

# Redis for queues
UPSTASH_REDIS_URL=redis://...
UPSTASH_REDIS_TOKEN=...
```

## ✅ Verification Steps

1. **Check Supabase Connection**:
   ```bash
   curl "https://your-project.supabase.co/rest/v1/" \
     -H "apikey: your-anon-key"
   ```

2. **Test Authentication**:
   ```bash
   # Should return user data if signed in
   curl "http://localhost:3000/api/auth/user" \
     -H "Cookie: your-session-cookies"
   ```

3. **Verify API Access**:
   ```bash
   # Should work after signing in
   curl "http://localhost:3000/api/health"
   ```

---

**Once you have Supabase and Upstash set up with the correct environment variables, the authentication error will be resolved!**
