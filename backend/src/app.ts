import cors from 'cors';
import express, { Application, Request, Response } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { verifyDatabaseConnection } from './config/database';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middlewares/error.middleware';
import authRoutes from './modules/auth/auth.routes';

const app: Application = express();

app.use(helmet());
app.use(cors({ origin: env.corsOrigin }));
app.use(express.json());
app.use(morgan('dev'));

app.get('/api/v1/health', async (_req: Request, res: Response) => {
  try {
    await verifyDatabaseConnection();
    res.status(200).json({
      status: 'ok',
      service: 'smart-business-management-system-api',
      database: 'connected',
      environment: env.nodeEnv,
    });
  } catch {
    res.status(503).json({
      status: 'error',
      service: 'smart-business-management-system-api',
      database: 'disconnected',
      environment: env.nodeEnv,
    });
  }
});

app.use('/api/v1/auth', authRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
