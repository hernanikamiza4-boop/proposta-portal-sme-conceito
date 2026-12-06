import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, RoleCode } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { ListUsersQueryDto } from './users.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListUsersQueryDto) {
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(query.search ? {
        OR: [
          { nif: { contains: query.search.trim(), mode: 'insensitive' } },
          { fullName: { contains: query.search.trim(), mode: 'insensitive' } },
          { phone: { contains: query.search.trim() } },
          { email: { contains: query.search.trim(), mode: 'insensitive' } },
        ],
      } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: { id: true, nif: true, fullName: true, phone: true, email: true, isActive: true, createdAt: true, roleLinks: { select: { role: { select: { code: true, name: true } } } }, postAssignments: { select: { post: { select: { id: true, code: true, name: true } } } } },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items, page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) };
  }

  async updateStatus(userId: string, isActive: boolean, actorId: string) {
    if (!isActive && userId === actorId) throw new BadRequestException('Não pode desactivar a sua própria conta.');
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, isActive: true, roleLinks: { select: { role: { select: { code: true } } } } },
    });
    if (!user) throw new NotFoundException('Utente não encontrado.');
    if (!isActive && user.roleLinks.some(({ role }) => role.code === RoleCode.ADMINISTRATOR)) {
      const activeAdmins = await this.prisma.user.count({
        where: { isActive: true, deletedAt: null, roleLinks: { some: { role: { code: RoleCode.ADMINISTRATOR } } } },
      });
      if (activeAdmins <= 1) throw new BadRequestException('Não é possível desactivar o último administrador activo.');
    }
    await this.prisma.$transaction(async (transaction) => {
      await transaction.user.update({ where: { id: userId }, data: { isActive } });
      if (!isActive) await transaction.refreshSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
      await transaction.auditLog.create({
        data: { actorId, action: isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED', entity: 'User', entityId: userId },
      });
    });
    return { id: userId, isActive };
  }

  async updateRoles(userId: string, roles: RoleCode[], actorId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, roleLinks: { select: { role: { select: { code: true } } } } },
    });
    if (!user) throw new NotFoundException('Utente não encontrado.');
    const wasAdmin = user.roleLinks.some(({ role }) => role.code === RoleCode.ADMINISTRATOR);
    if (wasAdmin && !roles.includes(RoleCode.ADMINISTRATOR)) {
      if (userId === actorId) throw new BadRequestException('Não pode remover o seu próprio perfil de administrador.');
      const activeAdmins = await this.prisma.user.count({
        where: { isActive: true, deletedAt: null, roleLinks: { some: { role: { code: RoleCode.ADMINISTRATOR } } } },
      });
      const activeUser = await this.prisma.user.findFirst({ where: { id: userId }, select: { isActive: true } });
      if (activeUser?.isActive && activeAdmins <= 1) throw new BadRequestException('Não é possível remover o último administrador activo.');
    }
    const roleRecords = await this.prisma.role.findMany({ where: { code: { in: roles } }, select: { id: true, code: true } });
    if (roleRecords.length !== roles.length) throw new NotFoundException('Uma ou mais permissões não existem.');

    return this.prisma.$transaction(async (transaction) => {
      await transaction.userRole.deleteMany({ where: { userId } });
      if (roleRecords.length) {
        await transaction.userRole.createMany({ data: roleRecords.map((role) => ({ userId, roleId: role.id })) });
      }
      await transaction.refreshSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await transaction.auditLog.create({
        data: { actorId, action: 'USER_ROLES_UPDATED', entity: 'User', entityId: userId, metadata: { roles } },
      });
      return { id: userId, roles: roleRecords.map((role) => role.code) };
    });
  }

  async updatePosts(userId: string, postIds: string[], actorId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true },
    });
    if (!user) throw new NotFoundException('Utilizador não encontrado.');

    const posts = await this.prisma.post.findMany({
      where: { id: { in: postIds }, deletedAt: null, isActive: true },
      select: { id: true },
    });
    if (posts.length !== postIds.length) {
      throw new NotFoundException('Um ou mais postos não existem ou estão inactivos.');
    }

    await this.prisma.$transaction(async (transaction) => {
      await transaction.userPostAssignment.deleteMany({ where: { userId } });
      if (postIds.length) {
        await transaction.userPostAssignment.createMany({
          data: postIds.map((postId) => ({ userId, postId })),
          skipDuplicates: true,
        });
      }
      await transaction.auditLog.create({
        data: {
          actorId,
          action: 'USER_POST_ASSIGNMENTS_UPDATED',
          entity: 'User',
          entityId: userId,
          metadata: { postIds },
        },
      });
    });

    return { id: userId, postIds };
  }
}
