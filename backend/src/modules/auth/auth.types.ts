import type { ShopStatus, UserRole, UserStatus } from '../../generated/prisma/client';

export interface JwtUserPayload {
  userId: string;
  shopId: string;
  role: UserRole;
}

export interface SafeShopInfo {
  id: string;
  shopName: string;
  email: string;
  phone: string;
  address: string | null;
  status: ShopStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface SafeUserInfo {
  id: string;
  shopId: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  status: UserStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthResponseData {
  token: string;
  user: SafeUserInfo;
  shop: SafeShopInfo;
}

export interface CurrentUserResponseData {
  user: SafeUserInfo;
  shop: SafeShopInfo;
}
