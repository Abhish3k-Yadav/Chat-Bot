# 🚀 Deployment Guide

## Environment Setup for Hosting

### Backend Environment Variables

When deploying to a hosting platform (Heroku, Render, Railway, etc.), set these environment variables:

```bash
# Server Configuration
PORT=3000
NODE_ENV=production
FRONTEND_URL=https://your-frontend-domain.com

# AI Service
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-1.5-flash

# Google Calendar Integration  
GOOGLE_SERVICE_ACCOUNT_EMAIL=your_service_account_email
GOOGLE_SERVICE_ACCOUNT_KEY_BASE64=your_base64_encoded_service_account_key
GOOGLE_CALENDAR_ID_PRIMARY=primary
```

### Frontend Environment Variables

```bash
# API Configuration
VITE_BACKEND_URL=https://your-backend-domain.com
```

## Deployment Steps

### 1. Backend Deployment

**For platforms like Heroku, Render, or Railway:**

1. Create a new app/service
2. Connect your GitHub repository
3. Set the environment variables listed above
4. Ensure the build command is: `npm run build`
5. Ensure the start command is: `node dist/server.js`
6. Deploy from the `/backend` folder

### 2. Frontend Deployment

**For platforms like Vercel, Netlify, or GitHub Pages:**

1. Create a new project
2. Connect your GitHub repository  
3. Set the environment variable: `VITE_BACKEND_URL=https://your-backend-domain.com`
4. Ensure the build command is: `npm run build`
5. Ensure the publish directory is: `dist`
6. Deploy from the `/frontend` folder

**For Render (Static Site) specifically:**

| Field | Value |
|-------|-------|
| Root Directory | `frontend` |
| Build Command | `npm install && npm run build` (or `npm ci && npm run build` if you add a lockfile) |
| Publish Directory | `dist` |
| Environment Variable | `VITE_BACKEND_URL=https://your-backend-domain.com` |

If you ever see `sh: 1: vite: Permission denied` during the build:

1. Ensure Root Directory is exactly `frontend` (otherwise devDependencies not installed).
2. Remove any `NODE_ENV=production` you may have set on the Static Site (it strips devDependencies).
3. Clear build cache (Render dashboard) and redeploy.
4. Fallback: change build script in `frontend/package.json` to:

```json
"build": "tsc -b && node node_modules/vite/bin/vite.js build"
```

5. (Optional) Pin Node version: add `.nvmrc` with `20` and `"engines": { "node": "20.x" }` in `package.json`.

After successful deploy, verify network calls in the browser use `VITE_BACKEND_URL` and the backend `/health` returns `{ ok: true }`.

### 3. CORS Configuration

Update the backend's CORS settings with your production frontend URL:

```typescript
// In server.ts
app.use(
  cors({
    origin: [
      process.env.FRONTEND_URL,
      'https://your-frontend-domain.com'
    ],
    // ... other options
  })
);
```

## Platform-Specific Notes

### Heroku

- Use the Heroku CLI: `heroku create your-app-name`
- Set environment variables: `heroku config:set VARIABLE_NAME=value`

### Render

- Environment variables are set in the dashboard
- Automatic deploys from GitHub branches
  - For static site with frontend+backend monorepo: set Root Directory, do **not** prefix Build Command with the folder name, and keep Publish Directory relative to the root directory (`dist`).

### Vercel (Frontend)

- Perfect for React applications
- Environment variables set in project settings
- Automatic preview deployments

### Netlify (Frontend)  

- Great for static sites
- Environment variables in site settings
- Form handling available

## Security Considerations

1. **Never commit `.env` files** - they're already in `.gitignore`
2. **Use HTTPS** in production
3. **Validate environment variables** on startup (already implemented)
4. **Keep API keys secure** - use your hosting platform's secret management
5. **Review CORS settings** - only allow your frontend domain

## Testing Production Build

### Backend

```bash
cd backend
npm run build
npm start
```

### Frontend  

```bash
cd frontend
npm run build
npm run preview
```

## Troubleshooting

### Common Issues

1. **CORS errors**: Check FRONTEND_URL environment variable
2. **Calendar API errors**: Verify Google service account credentials
3. **Build failures**: Ensure all dependencies are in package.json
4. **Port issues**: Let the hosting platform assign the PORT

### Environment Variable Validation

The backend includes automatic environment validation. If variables are missing, you'll see:

```text
❌ Missing required environment variables:
   - VARIABLE_NAME
💡 Please ensure all environment variables are set before deployment.
```

## Support

If you encounter issues during deployment:

1. Check the application logs
2. Verify all environment variables are set correctly
3. Test the API endpoints directly
4. Check CORS configuration

Your application is ready for production deployment! 🎉
