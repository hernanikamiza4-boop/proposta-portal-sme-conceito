import { config } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, RoleCode, ServiceCategory } from '@prisma/client';
import * as bcrypt from 'bcrypt';

config({ path: '../../.env' });

async function main(): Promise<void> {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
  const prisma = new PrismaClient({ adapter });
  try {
    const roles: [RoleCode, string][] = [
      [RoleCode.CITIZEN, 'Utente'],
      [RoleCode.TECHNICIAN, 'Técnico'],
      [RoleCode.POST_MANAGER, 'Gestor de Posto'],
      [RoleCode.ADMINISTRATOR, 'Administrador'],
    ];
    for (const [code, name] of roles) {
      await prisma.role.upsert({ where: { code }, update: { name }, create: { code, name } });
    }

    const adminValues = {
      nif: process.env.SEED_ADMIN_NIF,
      fullName: process.env.SEED_ADMIN_NAME,
      phone: process.env.SEED_ADMIN_PHONE,
      email: process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase(),
      password: process.env.SEED_ADMIN_PASSWORD,
    };
    const configuredAdmin = Object.values(adminValues).every((value) => Boolean(value));
    if (configuredAdmin) {
      if (Buffer.byteLength(adminValues.password!, 'utf8') > 72) throw new Error('SEED_ADMIN_PASSWORD excede 72 bytes UTF-8.');
      const adminRole = await prisma.role.findUniqueOrThrow({ where: { code: RoleCode.ADMINISTRATOR } });
      const passwordHash = await bcrypt.hash(adminValues.password!, 12);
      const admin = await prisma.user.upsert({
        where: { email: adminValues.email! },
        update: {
          nif: adminValues.nif!,
          fullName: adminValues.fullName!,
          phone: adminValues.phone!,
          isActive: true,
          deletedAt: null,
        },
        create: {
          nif: adminValues.nif!,
          fullName: adminValues.fullName!,
          phone: adminValues.phone!,
          email: adminValues.email!,
          passwordHash,
        },
        select: { id: true },
      });
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId: admin.id, roleId: adminRole.id } },
        update: {},
        create: { userId: admin.id, roleId: adminRole.id },
      });
    } else if (Object.values(adminValues).some((value) => Boolean(value))) {
      throw new Error('Configure todas as variáveis SEED_ADMIN_* para criar o administrador inicial.');
    }

    const services = [
      { code: 'PASSAPORTE-ORDINARIO', name: 'Passaporte Ordinário', category: ServiceCategory.PASSPORT, fee: 30000 },
      { code: 'RENOVACAO-PASSAPORTE', name: 'Renovação de Passaporte', category: ServiceCategory.PASSPORT, fee: 25000 },
      { code: 'VISTO-ORDINARIO', name: 'Visto Ordinário', category: ServiceCategory.VISA, fee: 45000 },
    ];
    for (const service of services) {
      await prisma.service.upsert({
        where: { code: service.code },
        update: { name: service.name, category: service.category, fee: service.fee },
        create: service,
      });
    }

    const luanda = await prisma.post.upsert({
      where: { code: 'LUANDA-CENTRAL' },
      update: {},
      create: {
        code: 'LUANDA-CENTRAL',
        name: 'Posto Central de Luanda',
        province: 'Luanda',
        municipality: 'Ingombota',
        address: 'Luanda, Angola',
      },
    });
    const seededServices = await prisma.service.findMany({ select: { id: true } });
    for (const service of seededServices) {
      await prisma.postService.upsert({
        where: { postId_serviceId: { postId: luanda.id, serviceId: service.id } },
        update: {},
        create: { postId: luanda.id, serviceId: service.id },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
