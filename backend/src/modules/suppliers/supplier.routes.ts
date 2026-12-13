import { Router } from 'express';
import { UserRole } from '../../generated/prisma/client';
import { authenticate } from '../../middlewares/auth.middleware';
import { authorizeRoles } from '../../middlewares/role.middleware';
import * as supplierController from './supplier.controller';

const router = Router();

router.use(authenticate);

router.post(
  '/',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  supplierController.createSupplier
);

router.get(
  '/',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  supplierController.listSuppliers
);

router.get(
  '/:id',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  supplierController.getSupplierById
);

router.put(
  '/:id',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  supplierController.updateSupplier
);

router.delete('/:id', authorizeRoles(UserRole.OWNER), supplierController.deleteSupplier);

router.patch(
  '/:id/status',
  authorizeRoles(UserRole.OWNER),
  supplierController.updateSupplierStatus
);

export default router;
