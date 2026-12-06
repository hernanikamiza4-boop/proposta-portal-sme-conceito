import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { AssignPostServicesDto, CreatePostDto } from './posts.dto';

@Injectable()
export class PostsService {
  constructor(private readonly prisma: PrismaService) {}

  list(province?: string) {
    return this.prisma.post.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        ...(province ? { province: { contains: province.trim(), mode: 'insensitive' } } : {}),
      },
      select: {
        id: true,
        code: true,
        name: true,
        province: true,
        municipality: true,
        address: true,
        dailyCapacity: true,
        timeZone: true,
        services: { select: { service: { select: { id: true, code: true, name: true } } } },
      },
      orderBy: [{ province: 'asc' }, { name: 'asc' }],
    });
  }

  async create(dto: CreatePostDto, actorId: string) {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const post = await transaction.post.create({
          data: {
            ...dto,
            code: dto.code.trim().toUpperCase(),
            province: dto.province.trim(),
            municipality: dto.municipality.trim(),
            name: dto.name.trim(),
            address: dto.address.trim(),
          },
        });
        await transaction.auditLog.create({
          data: { actorId, action: 'POST_CREATED', entity: 'Post', entityId: post.id },
        });
        return post;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Já existe um posto com este código.');
      }
      throw error;
    }
  }

  async updateCapacity(postId: string, dailyCapacity: number, actorId: string) {
    return this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.post.updateMany({
        where: { id: postId, deletedAt: null },
        data: { dailyCapacity },
      });
      if (!updated.count) throw new NotFoundException('Posto não encontrado.');
      await transaction.auditLog.create({
        data: { actorId, action: 'POST_CAPACITY_UPDATED', entity: 'Post', entityId: postId, metadata: { dailyCapacity } },
      });
      return transaction.post.findUnique({ where: { id: postId } });
    });
  }

  async assignServices(postId: string, dto: AssignPostServicesDto, actorId: string) {
    const activeServices = await this.prisma.service.findMany({
      where: { id: { in: dto.serviceIds }, isActive: true, deletedAt: null },
      select: { id: true },
    });
    if (activeServices.length !== dto.serviceIds.length) {
      throw new NotFoundException('Um ou mais serviços não existem ou estão inactivos.');
    }
    return this.prisma.$transaction(async (transaction) => {
      const post = await transaction.post.findFirst({ where: { id: postId, deletedAt: null }, select: { id: true } });
      if (!post) throw new NotFoundException('Posto não encontrado.');
      await transaction.postService.deleteMany({ where: { postId } });
      if (dto.serviceIds.length) {
        await transaction.postService.createMany({
          data: dto.serviceIds.map((serviceId) => ({ postId, serviceId })),
        });
      }
      await transaction.auditLog.create({
        data: { actorId, action: 'POST_SERVICES_UPDATED', entity: 'Post', entityId: postId, metadata: { serviceIds: dto.serviceIds } },
      });
      return transaction.post.findUnique({
        where: { id: postId },
        select: { id: true, code: true, name: true, services: { select: { service: { select: { id: true, name: true } } } } },
      });
    });
  }
}
