import { Router } from 'express';
import { UserRole } from '../../generated/prisma/client';
import { authenticate } from '../../middlewares/auth.middleware';
import { authorizeRoles } from '../../middlewares/role.middleware';
import * as productController from './product.controller';

const router = Router();

router.use(authenticate);

router.post(
  '/',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  productController.createProduct
);

router.get(
  '/',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  productController.listProducts
);

router.get(
  '/:id',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER),
  productController.getProductById
);

router.put(
  '/:id',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  productController.updateProduct
);

router.delete('/:id', authorizeRoles(UserRole.OWNER), productController.deleteProduct);

router.patch(
  '/:id/status',
  authorizeRoles(UserRole.OWNER),
  productController.updateProductStatus
);

export default router;
