import { Router } from 'express';
import { UserRole } from '../../generated/prisma/client';
import { authenticate } from '../../middlewares/auth.middleware';
import { authorizeRoles } from '../../middlewares/role.middleware';
import * as returnController from './return.controller';

const router = Router();

router.use(authenticate);

router.post(
  '/',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  returnController.createReturn
);

router.get(
  '/',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  returnController.listReturns
);

router.get(
  '/:id',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  returnController.getReturnById
);

export default router;
