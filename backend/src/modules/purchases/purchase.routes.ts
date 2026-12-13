import { Router } from 'express';
import { UserRole } from '../../generated/prisma/client';
import { authenticate } from '../../middlewares/auth.middleware';
import { authorizeRoles } from '../../middlewares/role.middleware';
import * as purchaseController from './purchase.controller';

const router = Router();

router.use(authenticate);

router.post(
  '/',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  purchaseController.createPurchase
);

router.get(
  '/',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  purchaseController.listPurchases
);

router.get(
  '/:id',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  purchaseController.getPurchaseById
);

router.put(
  '/:id',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  purchaseController.updatePurchase
);

router.patch(
  '/:id/receive',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  purchaseController.receivePurchase
);

router.patch(
  '/:id/cancel',
  authorizeRoles(UserRole.OWNER),
  purchaseController.cancelPurchase
);

export default router;
