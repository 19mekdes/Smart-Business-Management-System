import { Router } from 'express';
import { UserRole } from '../../generated/prisma/client';
import { authenticate } from '../../middlewares/auth.middleware';
import { authorizeRoles } from '../../middlewares/role.middleware';
import * as paymentController from '../payments/payment.controller';
import * as returnController from '../returns/return.controller';
import * as saleController from './sale.controller';

const router = Router();

router.use(authenticate);

router.post(
  '/',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  saleController.createSale
);

router.get(
  '/',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  saleController.listSales
);

router.get(
  '/:id',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  saleController.getSaleById
);

router.get(
  '/:id/items',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  saleController.getSaleItems
);

router.get(
  '/:id/receipt',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  saleController.getSaleReceipt
);

router.patch(
  '/:id/cancel',
  authorizeRoles(UserRole.OWNER),
  saleController.cancelSale
);

router.get(
  '/:saleId/payments',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  paymentController.getSalePayments
);

router.get(
  '/:saleId/payment-summary',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  paymentController.getSalePaymentSummary
);

router.get(
  '/:saleId/returns',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  returnController.getSaleReturns
);

router.get(
  '/:saleId/return-summary',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  returnController.getSaleReturnSummary
);

export default router;
