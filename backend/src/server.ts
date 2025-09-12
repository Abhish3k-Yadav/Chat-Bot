import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import helmet from 'helmet';
import { chatRouter } from './routes/chat.js';

// Environment validation for production deployment (warn in development)
function validateEnvironment() {
  const requiredEnvVars = [
    'GEMINI_API_KEY',
    'GOOGLE_SERVICE_ACCOUNT_EMAIL',
    'GOOGLE_SERVICE_ACCOUNT_KEY_BASE64',
    'GOOGLE_CALENDAR_ID_PRIMARY',
  ];

  const missingVars = requiredEnvVars.filter(
    (varName) => !process.env[varName]
  );

  if (missingVars.length > 0) {
    const isProduction = (process.env.NODE_ENV || '').toLowerCase() === 'production';
    if (isProduction) {
      console.error('❌ Missing required environment variables:');
      missingVars.forEach((varName) => {
        console.error(`   - ${varName}`);
      });
      console.error(
        '\n💡 Please ensure all environment variables are set before deployment.'
      );
      process.exit(1);
    } else {
      console.warn(
        '⚠️  Missing environment variables (running in development, continuing with limited functionality):',
        missingVars
      );
    }
  } else {
    console.log('✅ All required environment variables are present');
  }
}

// Validate environment on startup
validateEnvironment();

const app = express();

// Enhanced CORS configuration
app.use(
  cors({
    origin: (() => {
      // Support comma-separated origins via env; default to reflecting request origin in dev
      const envOrigins = process.env.FRONTEND_URL;
      if (envOrigins) {
        return envOrigins.split(',').map((o) => o.trim());
      }
      return [
        'http://localhost:5173',
        'http://localhost:5174',
        'http://localhost:3000',
      ];
    })(),
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  })
);

// Security and performance middleware
app.use(helmet());
app.use(compression());

// Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Request logging middleware
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// Health check endpoint
app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: '1.0.0',
  });
});

// Readiness endpoint (can be extended with dependency checks)
app.get('/ready', (_req, res) => {
  res.json({ ready: true, timestamp: new Date().toISOString() });
});

// API routes
app.use('/chat', chatRouter);

// Lightweight in-memory rate limiter (per-IP)
const rateMap = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000; // 1 minute
const MAX_REQ = Number(process.env.RATE_LIMIT_PER_MIN || 60);

app.use((req, res, next) => {
  const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = rateMap.get(ip) || { count: 0, resetAt: now + WINDOW_MS };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + WINDOW_MS;
  }
  entry.count += 1;
  rateMap.set(ip, entry);
  res.setHeader('X-RateLimit-Limit', String(MAX_REQ));
  res.setHeader('X-RateLimit-Remaining', String(Math.max(0, MAX_REQ - entry.count)));
  res.setHeader('X-RateLimit-Reset', String(Math.floor(entry.resetAt / 1000)));
  if (entry.count > MAX_REQ) return res.status(429).json({ error: 'Too Many Requests' });
  next();
});

// Basic analytics endpoints
type AnalyticsEvent = { type: string; ts: number; meta?: Record<string, unknown> };
const analytics: AnalyticsEvent[] = [];

app.post('/analytics', (req, res) => {
  const event = req.body as AnalyticsEvent;
  if (!event || !event.type) return res.status(400).json({ ok: false });
  analytics.push({ type: event.type, ts: Date.now(), meta: event.meta });
  // Keep memory bounded
  if (analytics.length > 1000) analytics.splice(0, analytics.length - 1000);
  res.json({ ok: true });
});

app.get('/metrics', (_req, res) => {
  const lastHour = Date.now() - 3600_000;
  const recent = analytics.filter((e) => e.ts >= lastHour);
  const counters = recent.reduce<Record<string, number>>((acc, e) => {
    acc[e.type] = (acc[e.type] || 0) + 1;
    return acc;
  }, {});
  res.json({ window: '1h', counts: counters });
});

// 404 handler
app.use((_req, res) => {
  res.status(404).json({
    error: 'Endpoint not found',
    message: 'The requested endpoint does not exist.',
  });
});

// Global error handler
app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error('Global error handler:', err);
    res.status(500).json({
      error: 'Internal server error',
      message: 'An unexpected error occurred. Please try again later.',
    });
  }
);

const port = Number(process.env.PORT ?? 3002);

app.listen(port, () => {
  console.log(`🚀 Server running on http://localhost:${port}`);
  console.log(`📋 Health check: http://localhost:${port}/health`);
  console.log(`💬 Chat endpoint: http://localhost:${port}/chat`);
  console.log(`🔧 Environment: ${process.env.NODE_ENV || 'development'}`);
});
