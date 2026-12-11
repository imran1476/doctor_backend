import cors from 'cors';
import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import { connectDatabase } from './config/db.js';
import { securityHeaders } from './middleware/security.js';
import analyticsRoutes from './routes/analytics.js';
import authRoutes from './routes/auth.js';
import doctorRoutes from './routes/doctors.js';
import patientRoutes from './routes/patients.js';

const app = express();

// Needed so req.ip is the real client IP behind Render / Railway / Nginx proxies.
app.set('trust proxy', 1);
app.disable('x-powered-by');

const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:3000')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

app.use(securityHeaders);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Origin not allowed by CORS'));
      }
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600,
  })
);

app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.use('/api/auth', authRoutes);
app.use('/api/doctors', doctorRoutes);
app.use('/api/patients', patientRoutes);
app.use('/api/analytics', analyticsRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Central error handler: malformed JSON, CORS rejections and anything unexpected
// always produce a clean JSON body instead of an HTML stack trace.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const message = err instanceof Error ? err.message : 'Unexpected server error';
  if (message === 'Origin not allowed by CORS') {
    res.status(403).json({ error: message });
    return;
  }
  const status = (err as { status?: number } | null)?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    res.status(status).json({ error: 'Invalid request body.' });
    return;
  }
  console.error('Unhandled error:', message);
  res.status(500).json({ error: 'Unexpected server error.' });
});

const PORT = Number(process.env.PORT) || 5000;

if (!process.env.SESSION_SECRET?.trim()) {
  console.warn(
    '[warn] SESSION_SECRET is not set. Using an ephemeral secret: all sessions are invalidated on every restart. Set SESSION_SECRET in production.'
  );
}

connectDatabase()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Doctor Tracker backend listening on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Database startup failure:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
