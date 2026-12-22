// Assemble the HTTP application for production startup and isolated tests.
import { createDiscovery } from './services/importService.js';
import { meRoutes } from './routes/me.js';
import { geoRoutes } from './routes/geo.js';
import { createNominatim } from './services/nominatimService.js';
import { adminRoutes } from './routes/admin.js';
import { claimRoutes } from './routes/claims.js';
import { ownerRoutes } from './routes/owner.js';
import { restaurantRoutes } from './routes/restaurants.js';
import { orderRoutes } from './routes/orders.js';
import { mapRoutes } from './routes/map.js';
import { deliveryRoutes } from './routes/delivery.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { logger, rememberMount } from './utils/logger.js';
import { sanitize } from './middleware/sanitize.js';
import { rateLimiters } from './middleware/rateLimiters.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';
import { authRoutes } from './routes/auth.js';
import { healthRoutes } from './routes/health.js';
// Keep API responses with account, address and order data out of HTTP caches.
function privateResponse(req, res, next) {
  res.set('Cache-Control', 'no-store');
  next();
}
// Build an app from validated settings and optional test-only routes.
export function createApp(env, extraRoutes) {
  const app = express();
  app.locals.env = env;
  const limits = rateLimiters(env);
  app.use(
    helmet(),
    privateResponse,
    cors({ origin: [env.CLIENT_ORIGIN] }),
    logger,
    limits.global,
    express.json({ limit: '100kb' }),
    sanitize,
  );
  app.use('/api/health', rememberMount, healthRoutes);
  app.use('/api/auth', rememberMount, authRoutes(limits));
  app.locals.discover = createDiscovery(env);
  app.locals.nominatim = createNominatim(env);
  app.use('/api/me', rememberMount, meRoutes);
  app.use('/api/geo', rememberMount, geoRoutes(limits));
  app.use('/api/admin', rememberMount, adminRoutes);
  app.use('/api/claims', rememberMount, claimRoutes(limits));
  app.use('/api/owner', rememberMount, ownerRoutes);
  app.use('/api/restaurants', rememberMount, restaurantRoutes);
  app.use('/api/orders', rememberMount, orderRoutes(limits));
  app.use('/api/map', rememberMount, mapRoutes(limits));
  app.use('/api/delivery', rememberMount, deliveryRoutes);
  if (extraRoutes) app.use(extraRoutes);
  app.use(notFound, errorHandler);
  return app;
}
