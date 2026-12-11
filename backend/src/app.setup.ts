import { INestApplication, ValidationPipe } from '@nestjs/common';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';

/** Middleware, CORS, pipes and prefix shared by the long-running server and the Vercel handler. */
export function configureApp(app: INestApplication) {
  // Render / reverse proxies — needed for accurate rate limits and IP logging
  const expressApp = app.getHttpAdapter().getInstance();
  expressApp.set('trust proxy', 1);

  // Enable security headers with Helmet
  const compression = require('compression');
  const helmet = require('helmet');
  const cookieParser = require('cookie-parser');
  app.use(compression()); // Gzip all responses — reduces payload by 60-80%
  app.use(cookieParser());
  app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "https://res.cloudinary.com"],
        connectSrc: ["'self'"],
      },
    },
  }));

  // Enable CORS with specific whitelist for security
  // Credentialed CORS: only exact, trusted origins. Never allow a wildcard host pattern
  // (e.g. *.vercel.app) — anyone can deploy a page there and read authenticated responses.
  // Preview deployments can be added explicitly via CORS_EXTRA_ORIGINS (comma-separated).
  const normalizeOrigin = (o?: string) => o?.trim().replace(/\/+$/, '') || '';
  const isProduction = process.env.NODE_ENV === 'production';
  const allowedOrigins = new Set<string>(
    [
      'https://flamingo-store1.com',
      'https://www.flamingo-store1.com',
      ...(isProduction
        ? []
        : ['http://localhost:3000', 'http://localhost:3001', 'http://localhost:3002']),
      normalizeOrigin(process.env.FRONTEND_URL),
      ...(process.env.CORS_EXTRA_ORIGINS || '').split(',').map(normalizeOrigin),
    ].filter(Boolean),
  );

  app.enableCors({
    origin: (origin, callback) => {
      // Non-browser clients (curl, mobile apps, same-origin) send no Origin.
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      }
    },
    credentials: true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    allowedHeaders: 'Content-Type, Accept, Authorization, X-Requested-With',
  });

  // Enable body parser with reasonable limit
  const express = require('express');
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ limit: '10mb', extended: true }));

  // Enable validation with strict whitelisting
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }));

  // Set global prefix
  app.setGlobalPrefix('api');

  // Register global exception filter
  app.useGlobalFilters(new AllExceptionsFilter());

  // Serve uploads
  const path = require('path');
  app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));
}
