import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import jobRoutes from './routes/jobRoutes.js';
import scrapeRoutes from './routes/scrapeRoutes.js';
import errorHandler from './middleware/errorHandler.js';
import uploadRoutes from './routes/uploadRoutes.js';
import profileRoutes from './routes/profileRoutes.js';
import { allowedOrigins, originGuard } from './middleware/originGuard.js';
import { ensureUploadsDir } from './config/paths.js';

const app = express();

ensureUploadsDir();

// Middleware. No cookie auth exists in the single-user app: CORS is for the
// Vite dev origin only, and originGuard blocks cross-origin mutations.
app.use(
  cors({
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
  }),
);
app.use(helmet());
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(originGuard);

// Request logging
app.use((req, res, next) => {
  console.log(`${req.method} ${req.path}`);
  next();
});

// Health check (reports database reachability honestly)
app.get('/health', (req, res) => {
  const databaseUp = mongoose.connection.readyState === 1;
  res.status(databaseUp ? 200 : 503).json({
    status: databaseUp ? 'OK' : 'DEGRADED',
    database: databaseUp ? 'up' : 'down',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Routes
app.use('/api/jobs', jobRoutes);
app.use('/api/scrape', scrapeRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/profile', profileRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
    error: 'Route not found',
  });
});

// Error handler
app.use(errorHandler);

export default app;
