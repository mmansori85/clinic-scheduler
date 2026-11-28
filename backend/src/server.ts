import fs from 'fs';
import path from 'path';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import { config } from './config/index.js';
import { initRealtime } from './realtime/index.js';
import { pool } from './db/index.js';
import { ensureDatabaseReady } from './db/bootstrap.js';

// Route modules
import { authRoutes } from './modules/auth/routes.js';
import { brandingRoutes } from './modules/branding/routes.js';
import { userRoutes } from './modules/users/routes.js';
import { locationRoutes } from './modules/locations/routes.js';
import { appointmentTypeRoutes } from './modules/appointment-types/routes.js';
import { patientRoutes } from './modules/patients/routes.js';
import { calendarRoutes } from './modules/calendar/routes.js';
import { appointmentRoutes } from './modules/appointments/routes.js';
import { surgeryRoutes } from './modules/surgeries/routes.js';
import { availabilityRoutes } from './modules/availability/routes.js';
import { waitingListRoutes } from './modules/waiting-list/routes.js';
import { notificationRoutes } from './modules/notifications/routes.js';
import { auditRoutes } from './modules/audit/routes.js';
import { dashboardRoutes } from './modules/dashboard/routes.js';

const server = Fastify({
  logger: config.nodeEnv === 'development',
  trustProxy: true,
});

function resolveFrontendDist(): string | null {
  const candidates = [
    config.frontendDistPath,
    path.resolve(__dirname, '../../frontend/dist'),
    path.resolve(process.cwd(), '../frontend/dist'),
    path.resolve(process.cwd(), 'public'),
  ].filter(Boolean);

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

async function main() {
  // Auto-initialize database schema and seed data on first run
  await ensureDatabaseReady();

  // Plugins
  await server.register(cors, {
    origin: true,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  await server.register(cookie, {
    secret: config.jwtSecret,
  });

  // Health check with real PostgreSQL connectivity probe
  server.get('/api/v1/health', async (_request, reply) => {
    try {
      await pool.query('SELECT 1');
      return {
        status: 'healthy',
        time: new Date().toISOString(),
        uptimeSeconds: Math.floor(process.uptime()),
        database: 'connected',
      };
    } catch {
      return reply.status(503).send({
        status: 'unhealthy',
        time: new Date().toISOString(),
        database: 'disconnected',
      });
    }
  });

  // API v1 Routes
  await server.register(brandingRoutes, { prefix: '/api/v1/branding' });
  await server.register(authRoutes, { prefix: '/api/v1/auth' });
  await server.register(userRoutes, { prefix: '/api/v1/users' });
  await server.register(locationRoutes, { prefix: '/api/v1/locations' });
  await server.register(appointmentTypeRoutes, { prefix: '/api/v1/appointment-types' });
  await server.register(patientRoutes, { prefix: '/api/v1/patients' });
  await server.register(calendarRoutes, { prefix: '/api/v1/calendar' });
  await server.register(appointmentRoutes, { prefix: '/api/v1/appointments' });
  await server.register(surgeryRoutes, { prefix: '/api/v1/surgeries' });
  await server.register(availabilityRoutes, { prefix: '/api/v1/availability' });
  await server.register(waitingListRoutes, { prefix: '/api/v1/waiting-list' });
  await server.register(notificationRoutes, { prefix: '/api/v1/notifications' });
  await server.register(auditRoutes, { prefix: '/api/v1/audit-logs' });
  await server.register(dashboardRoutes, { prefix: '/api/v1/dashboard' });

  // Serve built frontend SPA when deployed as a single unified service (e.g. Render)
  const frontendDist = resolveFrontendDist();
  if (frontendDist && (config.nodeEnv === 'production' || config.frontendDistPath)) {
    await server.register(fastifyStatic, {
      root: frontendDist,
      prefix: '/',
      wildcard: false,
    });

    server.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith('/api/') || request.url.startsWith('/socket.io/')) {
        return reply.status(404).send({ error: 'Not Found', message: `Route ${request.method} ${request.url} not found` });
      }
      return reply.sendFile('index.html');
    });

    console.log(`📦 Serving frontend SPA from ${frontendDist}`);
  }

  // Initialize Socket.IO on Fastify's underlying HTTP server
  initRealtime(server.server);

  try {
    await server.listen({ port: config.port, host: config.host });
    console.log(`🚀 Orthopedic Platform API running on http://localhost:${config.port}`);
  } catch (err) {
    server.log.error(err);
    process.exit(1);
  }
}

// Graceful shutdown
const signals: NodeJS.Signals[] = ['SIGINT', 'SIGTERM'];
for (const signal of signals) {
  process.on(signal, async () => {
    console.log(`Received ${signal}, closing server...`);
    await server.close();
    await pool.end();
    process.exit(0);
  });
}

main();
