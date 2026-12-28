import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import apiRoutes from './routes/index.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import { env } from './config/env.js';
import { apiRateLimiter } from './middleware/rateLimit.js';

const app = express();
app.set('trust proxy', env.trustProxy);
app.set('query parser', 'simple');
app.disable('x-powered-by');
app.use(helmet());
app.get('/health', (_req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));
app.use(cors({
  origin(origin, callback) {
    // Requests without Origin (health checks, curl, server-to-server) are not browser CORS requests.
    if (!origin || env.clientUrls.includes(origin)) return callback(null, true);
    const error = new Error('Origin is not allowed by CORS');
    error.status = 403;
    return callback(error);
  },
  credentials: true,
  methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(morgan(env.nodeEnv === 'development' ? 'dev' : 'combined'));
// This route must receive the original bytes for Razorpay HMAC verification.
app.use('/api/webhooks/razorpay', express.raw({ type: 'application/json', limit: '1mb', inflate: false }));
app.use('/api', apiRateLimiter);
app.use(express.json({ limit: '1mb' }));
app.use('/api', apiRoutes);
app.use(notFound);
app.use(errorHandler);

export default app;
