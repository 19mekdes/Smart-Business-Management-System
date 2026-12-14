import { Router } from 'express';
import { UserRole } from '../../generated/prisma/client';
import { authenticate } from '../../middlewares/auth.middleware';
import { authorizeRoles } from '../../middlewares/role.middleware';
import * as reportController from './report.controller';

const router = Router();

router.use(authenticate);

router.get(
  '/dashboard',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  reportController.getDashboardReport
);

router.get(
  '/sales',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  reportController.getSalesReport
);

router.get(
  '/profit-loss',
  authorizeRoles(UserRole.OWNER),
  reportController.getProfitLossReport
);

router.get(
  '/purchases',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  reportController.getPurchaseReport
);

router.get(
  '/inventory',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  reportController.getInventoryReport
);

router.get(
  '/payments',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  reportController.getPaymentReport
);

router.get(
  '/returns',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  reportController.getReturnsReport
);

router.get(
  '/stock-alerts',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  reportController.getStockAlertReport
);

export default router;
