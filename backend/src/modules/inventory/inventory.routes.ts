import { Router } from 'express';
import { UserRole } from '../../generated/prisma/client';
import { authenticate } from '../../middlewares/auth.middleware';
import { authorizeRoles } from '../../middlewares/role.middleware';
import * as inventoryController from './inventory.controller';

const router = Router();

router.use(authenticate);

// Static sub-routes must be registered before /:productId
router.get(
  '/low-stock',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  inventoryController.getLowStockProducts
);

router.get(
  '/out-of-stock',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  inventoryController.getOutOfStockProducts
);

router.get(
  '/movements',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  inventoryController.listInventoryMovements
);

router.get(
  '/',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  inventoryController.listInventory
);

router.get(
  '/:productId',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  inventoryController.getProductInventory
);

router.get(
  '/:productId/batches',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  inventoryController.getProductBatches
);

export default router;
