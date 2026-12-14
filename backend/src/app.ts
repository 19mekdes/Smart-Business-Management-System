import cors from 'cors';
import express, { Application, NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { verifyDatabaseConnection } from './config/database';
import { env } from './config/env';
import { openApiSpec, swaggerServe, swaggerSetup } from './config/swagger';
import { errorHandler, notFoundHandler } from './middlewares/error.middleware';
import alertRoutes from './modules/alerts/alert.routes';
import authRoutes from './modules/auth/auth.routes';
import categoryRoutes from './modules/categories/category.routes';
import inventoryRoutes from './modules/inventory/inventory.routes';
import paymentRoutes from './modules/payments/payment.routes';
import productRoutes from './modules/products/product.routes';
import purchaseRoutes from './modules/purchases/purchase.routes';
import reportRoutes from './modules/reports/report.routes';
import returnRoutes from './modules/returns/return.routes';
import saleRoutes from './modules/sales/sale.routes';
import shopRoutes from './modules/shops/shop.routes';
import supplierRoutes from './modules/suppliers/supplier.routes';
import userRoutes from './modules/users/user.routes';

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

app.get('/api-docs.json', (_req: Request, res: Response) => {
  res.status(200).json(openApiSpec);
});

app.use(
  '/api-docs',
  (_req: Request, res: Response, next: NextFunction) => {
    res.removeHeader('Content-Security-Policy');
    next();
  },
  swaggerServe,
  swaggerSetup
);

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/shops', shopRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/categories', categoryRoutes);
app.use('/api/v1/products', productRoutes);
app.use('/api/v1/suppliers', supplierRoutes);
app.use('/api/v1/purchases', purchaseRoutes);
app.use('/api/v1/inventory', inventoryRoutes);
app.use('/api/v1/sales', saleRoutes);
app.use('/api/v1/payments', paymentRoutes);
app.use('/api/v1/returns', returnRoutes);
app.use('/api/v1/stock-alerts', alertRoutes);
app.use('/api/v1/reports', reportRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
