import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { Prisma, RoleCode, User } from '@prisma/client';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import nodemailer from 'nodemailer';
import { LoginDto, RegisterDto } from './auth.dto';
import { AccessTokenPayload, RefreshTokenPayload } from './auth.types';
import { PrismaService } from '../database/prisma.service';

const PASSWORD_HASH_ROUNDS = 12;
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
const ROLE_NAMES: Record<RoleCode, string> = {
  CITIZEN: 'Utente',
  TECHNICIAN: 'Técnico',
  POST_MANAGER: 'Gestor de Posto',
  ADMINISTRATOR: 'Administrador',
};

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly dummyPasswordHash: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {
    this.dummyPasswordHash = bcrypt.hash(randomBytes(32).toString('hex'), PASSWORD_HASH_ROUNDS);
  }

  async register(dto: RegisterDto) {
    this.validateBcryptPassword(dto.password);
    const nif = dto.nif.trim().toUpperCase();
    const email = dto.email.trim().toLowerCase();
    const phone = dto.phone.trim();
    const passwordHash = await bcrypt.hash(dto.password, PASSWORD_HASH_ROUNDS);

    try {
      const user = await this.prisma.$transaction(async (transaction) => {
        const citizenRole = await transaction.role.upsert({
          where: { code: RoleCode.CITIZEN },
          update: {},
          create: { code: RoleCode.CITIZEN, name: ROLE_NAMES.CITIZEN },
        });
        const created = await transaction.user.create({
          data: {
            nif,
            fullName: dto.fullName.trim(),
            phone,
            email,
            passwordHash,
            roleLinks: { create: { roleId: citizenRole.id } },
          },
          include: { roleLinks: { include: { role: true } } },
        });
        await transaction.auditLog.create({
          data: {
            actorId: created.id,
            action: 'USER_REGISTERED',
            entity: 'User',
            entityId: created.id,
          },
        });
        return created;
      });

      return this.issueTokens(user);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('NIF, telemóvel ou email já registado.');
      }
      throw error;
    }
  }

  async login(dto: LoginDto) {
    this.validateBcryptPassword(dto.password);
    const identifier = dto.identifier.trim();
    const user = await this.prisma.user.findFirst({
      where: {
        deletedAt: null,
        OR: [
          { nif: identifier.toUpperCase() },
          { phone: identifier },
          { email: identifier.toLowerCase() },
        ],
      },
      include: { roleLinks: { include: { role: true } } },
    });

    const validPassword = user
      ? await bcrypt.compare(dto.password, user.passwordHash)
      : await bcrypt.compare(dto.password, await this.dummyPasswordHash);
    if (!user || !user.isActive || !validPassword) {
      throw new UnauthorizedException('Credenciais inválidas.');
    }
    return this.issueTokens(user);
  }

  async refresh(refreshToken: string) {
    let payload: RefreshTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<RefreshTokenPayload>(refreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Refresh token inválido ou expirado.');
    }
    if (payload.typ !== 'refresh' || !payload.jti || !payload.sub) {
      throw new UnauthorizedException('Refresh token inválido.');
    }

    const session = await this.prisma.refreshSession.findUnique({
      where: { jti: payload.jti },
      include: { user: { include: { roleLinks: { include: { role: true } } } } },
    });
    if (!session || session.userId !== payload.sub || session.revokedAt || session.expiresAt <= new Date()) {
      throw new UnauthorizedException('Sessão inválida ou expirada.');
    }
    if (!(await bcrypt.compare(refreshToken, session.tokenHash))) {
      throw new UnauthorizedException('Refresh token inválido.');
    }
    if (!session.user.isActive || session.user.deletedAt) {
      throw new UnauthorizedException('Conta indisponível.');
    }

    const pair = await this.createTokenPair(session.user);
    await this.prisma.$transaction(async (transaction) => {
      const revoked = await transaction.refreshSession.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (revoked.count !== 1) throw new UnauthorizedException('Sessão já utilizada.');
      await transaction.refreshSession.create({
        data: {
          jti: pair.jti,
          userId: session.userId,
          tokenHash: pair.tokenHash,
          expiresAt: pair.refreshExpiresAt,
        },
      });
    });

    return { accessToken: pair.accessToken, refreshToken: pair.refreshToken, user: this.toPublicUser(session.user) };
  }

  async logout(refreshToken: string) {
    try {
      const payload = await this.jwt.verifyAsync<RefreshTokenPayload>(refreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
      if (payload.typ === 'refresh' && payload.jti) {
        await this.prisma.refreshSession.updateMany({
          where: { jti: payload.jti, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    } catch {
      // Logout is idempotent, including for expired tokens.
    }
    return { message: 'Sessão terminada.' };
  }

  async forgotPassword(emailAddress: string) {
    const smtpHost = this.config.get<string>('SMTP_HOST');
    const webOrigin = this.config.getOrThrow<string>('WEB_ORIGIN');
    const isLocalDevelopment = this.config.get<string>('NODE_ENV') === 'development'
      && ['localhost', '127.0.0.1'].includes(new URL(webOrigin).hostname);
    if (!smtpHost && !isLocalDevelopment) {
      this.logger.warn('Recuperação de palavra-passe indisponível: SMTP não configurado.');
      throw new ServiceUnavailableException('O serviço de recuperação está temporariamente indisponível.');
    }

    const genericResponse = {
      message: 'Se existir uma conta associada, receberá instruções para redefinir a palavra-passe.',
    };
    const user = await this.prisma.user.findFirst({
      where: { email: emailAddress.trim().toLowerCase(), isActive: true, deletedAt: null },
      select: { id: true, email: true },
    });
    if (!user) return genericResponse;

    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
      },
    });

    const resetUrl = new URL('/redefinir-senha', webOrigin);
    resetUrl.searchParams.set('token', token);

    if (!smtpHost) {
      this.logger.warn('SMTP ausente; link de recuperação disponível apenas no ambiente local de desenvolvimento.');
      return { ...genericResponse, developmentResetUrl: resetUrl.toString() };
    }

    const transport = nodemailer.createTransport({
      host: smtpHost,
      port: Number(this.config.get<string>('SMTP_PORT', '587')),
      secure: this.config.get<string>('SMTP_SECURE', 'false') === 'true',
      auth: this.config.get<string>('SMTP_USER')
        ? {
            user: this.config.getOrThrow<string>('SMTP_USER'),
            pass: this.config.getOrThrow<string>('SMTP_PASSWORD'),
          }
        : undefined,
    });

    try {
      await transport.sendMail({
        from: this.config.getOrThrow<string>('SMTP_FROM'),
        to: user.email,
        subject: 'Redefinição da palavra-passe',
        text: `Use este endereço para redefinir a palavra-passe. O link expira em 60 minutos: ${resetUrl.toString()}`,
      });
    } catch {
      await this.prisma.passwordResetToken.updateMany({
        where: { tokenHash, usedAt: null },
        data: { usedAt: new Date() },
      });
      throw new ServiceUnavailableException('Não foi possível enviar as instruções neste momento.');
    }
    return genericResponse;
  }

  async resetPassword(token: string, password: string) {
    this.validateBcryptPassword(password);
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const reset = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true, usedAt: true },
    });
    const now = new Date();
    if (!reset || reset.usedAt || reset.expiresAt <= now) {
      throw new UnauthorizedException('O link de redefinição é inválido ou expirou.');
    }

    const passwordHash = await bcrypt.hash(password, PASSWORD_HASH_ROUNDS);
    await this.prisma.$transaction(async (transaction) => {
      const consumed = await transaction.passwordResetToken.updateMany({
        where: { id: reset.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (consumed.count !== 1) {
        throw new UnauthorizedException('O link de redefinição é inválido ou expirou.');
      }
      await transaction.user.update({ where: { id: reset.userId }, data: { passwordHash } });
      await transaction.refreshSession.updateMany({
        where: { userId: reset.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await transaction.auditLog.create({
        data: {
          actorId: reset.userId,
          action: 'PASSWORD_RESET',
          entity: 'User',
          entityId: reset.userId,
        },
      });
    });
    return { message: 'Palavra-passe atualizada. Inicie sessão novamente.' };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: {
        id: true,
        nif: true,
        fullName: true,
        phone: true,
        email: true,
        createdAt: true,
        roleLinks: { select: { role: { select: { code: true, name: true } } } },
      },
    });
    if (!user) throw new UnauthorizedException('Conta indisponível.');
    return {
      id: user.id,
      nif: user.nif,
      fullName: user.fullName,
      phone: user.phone,
      email: user.email,
      createdAt: user.createdAt,
      roles: user.roleLinks.map(({ role }) => ({ code: role.code, name: role.name })),
    };
  }

  private async issueTokens(user: User & { roleLinks: { role: { code: RoleCode } }[] }) {
    const pair = await this.createTokenPair(user);
    await this.prisma.refreshSession.create({
      data: {
        jti: pair.jti,
        userId: user.id,
        tokenHash: pair.tokenHash,
        expiresAt: pair.refreshExpiresAt,
      },
    });
    return {
      accessToken: pair.accessToken,
      refreshToken: pair.refreshToken,
      user: this.toPublicUser(user),
    };
  }

  private async createTokenPair(user: User & { roleLinks: { role: { code: RoleCode } }[] }) {
    const accessSecret = this.config.getOrThrow<string>('JWT_ACCESS_SECRET');
    const refreshSecret = this.config.getOrThrow<string>('JWT_REFRESH_SECRET');
    const accessTtl = this.config.get<string>('JWT_ACCESS_TTL', '15m');
    const refreshTtl = this.config.get<string>('JWT_REFRESH_TTL', '7d');
    const roles = user.roleLinks.map(({ role }) => role.code);
    const jti = randomUUID();

    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(
        { sub: user.id, roles, typ: 'access' } satisfies AccessTokenPayload,
        { secret: accessSecret, expiresIn: accessTtl as JwtSignOptions['expiresIn'] },
      ),
      this.jwt.signAsync(
        { sub: user.id, jti, typ: 'refresh' } satisfies RefreshTokenPayload,
        { secret: refreshSecret, expiresIn: refreshTtl as JwtSignOptions['expiresIn'] },
      ),
    ]);
    return {
      accessToken,
      refreshToken,
      jti,
      tokenHash: await bcrypt.hash(refreshToken, PASSWORD_HASH_ROUNDS),
      refreshExpiresAt: new Date(Date.now() + this.durationToMilliseconds(refreshTtl)),
    };
  }

  private durationToMilliseconds(value: string): number {
    const match = /^(\d+)([smhd])$/.exec(value);
    if (!match) throw new Error('JWT TTL deve usar um valor como 15m ou 7d.');
    const factors = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
    return Number(match[1]) * factors[match[2] as keyof typeof factors];
  }

  private validateBcryptPassword(password: string): void {
    if (Buffer.byteLength(password, 'utf8') > 72) {
      throw new BadRequestException('A palavra-passe não pode exceder 72 bytes UTF-8.');
    }
  }

  private toPublicUser(user: User & { roleLinks: { role: { code: RoleCode } }[] }) {
    return {
      id: user.id,
      nif: user.nif,
      fullName: user.fullName,
      phone: user.phone,
      email: user.email,
      roles: user.roleLinks.map(({ role }) => role.code),
    };
  }
}
