import { RoleCode } from '@prisma/client';

export interface AccessTokenPayload {
  sub: string;
  roles: RoleCode[];
  typ: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  typ: 'refresh';
}

export interface AuthenticatedUser {
  id: string;
  roles: RoleCode[];
}
