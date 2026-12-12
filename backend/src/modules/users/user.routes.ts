import { Router } from 'express';
import { UserRole } from '../../generated/prisma/client';
import { authenticate } from '../../middlewares/auth.middleware';
import { authorizeRoles } from '../../middlewares/role.middleware';
import * as userController from './user.controller';

const router = Router();

router.use(authenticate);

router.post('/', authorizeRoles(UserRole.OWNER), userController.createEmployee);

router.get(
  '/',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  userController.listEmployees
);

router.get(
  '/:id',
  authorizeRoles(UserRole.OWNER, UserRole.MANAGER),
  userController.getEmployeeById
);

router.put('/:id', authorizeRoles(UserRole.OWNER), userController.updateEmployee);

router.patch(
  '/:id/status',
  authorizeRoles(UserRole.OWNER),
  userController.updateEmployeeStatus
);

export default router;
