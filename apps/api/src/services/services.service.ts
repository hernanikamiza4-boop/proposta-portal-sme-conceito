import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { CreateServiceDto } from './services.dto';

@Injectable()
export class ServicesService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.service.findMany({
      where: { isActive: true, deletedAt: null },
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        category: true,
        fee: true,
        estimatedDurationMinutes: true,
        posts: {
          where: { post: { isActive: true, deletedAt: null } },
          select: { post: { select: { id: true, code: true, name: true, province: true, municipality: true } } },
        },
      },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
  }

  async create(dto: CreateServiceDto, actorId: string) {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const service = await transaction.service.create({
          data: {
            code: dto.code.trim().toUpperCase(),
            name: dto.name.trim(),
            description: dto.description?.trim(),
            category: dto.category,
            fee: new Prisma.Decimal(dto.fee),
            estimatedDurationMinutes: dto.estimatedDurationMinutes,
          },
        });
        await transaction.auditLog.create({
          data: { actorId, action: 'SERVICE_CREATED', entity: 'Service', entityId: service.id },
        });
        return service;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Já existe um serviço com este código.');
      }
      throw error;
    }
  }

  async updateStatus(serviceId: string, isActive: boolean, actorId: string) {
    return this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.service.updateMany({
        where: { id: serviceId, deletedAt: null },
        data: { isActive },
      });
      if (!updated.count) throw new NotFoundException('Serviço não encontrado.');
      await transaction.auditLog.create({
        data: { actorId, action: isActive ? 'SERVICE_ACTIVATED' : 'SERVICE_DEACTIVATED', entity: 'Service', entityId: serviceId },
      });
      return transaction.service.findUnique({ where: { id: serviceId } });
    });
  }
}
