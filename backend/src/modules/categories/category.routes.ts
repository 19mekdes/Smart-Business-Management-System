import { Router } from 'express';
import { UserRole } from '../../generated/prisma/client';
import { authenticate } from '../../middlewares/auth.middleware';
import { authorizeRoles } from '../../middlewares/role.middleware';
import * as categoryController from './category.controller';

const router = Router();

router.use(authenticate);

router.post(
  '/',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  categoryController.createCategory
);

router.get(
  '/',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  categoryController.listCategories
);

router.get(
  '/:id',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  categoryController.getCategoryById
);

router.put(
  '/:id',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  categoryController.updateCategory
);

router.delete(
  '/:id',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  categoryController.deleteCategory
);

export default router;
