import { Router } from 'express';
import { UserRole } from '../../generated/prisma/client';
import { authenticate } from '../../middlewares/auth.middleware';
import { authorizeRoles } from '../../middlewares/role.middleware';
import * as paymentController from './payment.controller';

const router = Router();

router.use(authenticate);

router.post(
  '/',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  paymentController.recordPayment
);

router.get(
  '/',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  paymentController.listPayments
);

router.get(
  '/:id',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  paymentController.getPaymentById
);

export default router;
