import { Router } from 'express';
import { UserRole } from '../../generated/prisma/client';
import { authenticate } from '../../middlewares/auth.middleware';
import { authorizeRoles } from '../../middlewares/role.middleware';
import * as shopController from './shop.controller';

const router = Router();

router.use(authenticate);

router.get(
  '/me',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  shopController.getMyShop
);

router.put('/me', authorizeRoles(UserRole.OWNER), shopController.updateMyShop);

export default router;
