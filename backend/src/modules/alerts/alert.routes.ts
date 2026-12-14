import { Router } from 'express';
import { UserRole } from '../../generated/prisma/client';
import { authenticate } from '../../middlewares/auth.middleware';
import { authorizeRoles } from '../../middlewares/role.middleware';
import * as alertController from './alert.controller';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  alertController.listAlerts
);

router.get(
  '/summary',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  alertController.getAlertSummary
);

router.get(
  '/low-stock',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  alertController.listLowStockProducts
);

router.get(
  '/out-of-stock',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  alertController.listOutOfStockProducts
);

router.get(
  '/:id',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  alertController.getAlertById
);

router.patch(
  '/:id/acknowledge',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  alertController.acknowledgeAlert
);

export default router;
