import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import { Throttle } from '@nestjs/throttler';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
} from './auth.dto';
import { AuthService } from './auth.service';
import { AuthenticatedUser } from './auth.types';
import { Request, Response } from 'express';

const REFRESH_COOKIE = 'sme_refresh';
const REFRESH_COOKIE_PATH = '/api/v1/auth';

@ApiTags('Autenticação')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Registar um utente' })
  async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) response: Response) {
    return this.toSessionResponse(await this.authService.register(dto), response);
  }

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Iniciar sessão com NIF ou telemóvel' })
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) response: Response) {
    return this.toSessionResponse(await this.authService.login(dto), response);
  }

  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({ summary: 'Rodar o refresh token' })
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const refreshToken = request.cookies?.[REFRESH_COOKIE];
    if (!refreshToken) return this.authService.refresh('');
    return this.toSessionResponse(await this.authService.refresh(refreshToken), response);
  }

  @Post('logout')
  @HttpCode(200)
  @ApiOperation({ summary: 'Terminar a sessão' })
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const result = await this.authService.logout(request.cookies?.[REFRESH_COOKIE] ?? '');
    response.clearCookie(REFRESH_COOKIE, this.cookieOptions());
    return result;
  }

  @Post('forgot-password')
  @HttpCode(202)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @ApiOperation({ summary: 'Solicitar recuperação de palavra-passe' })
  @ApiOkResponse({ description: 'Resposta genérica para proteger a privacidade da conta.' })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto.email);
  }

  @Post('reset-password')
  @HttpCode(200)
  @ApiOperation({ summary: 'Definir uma nova palavra-passe' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto.token, dto.password);
  }

  @Get('me')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Consultar o perfil da sessão atual' })
  me(@Req() request: { user: AuthenticatedUser }) {
    return this.authService.getProfile(request.user.id);
  }

  private toSessionResponse(
    session: { accessToken: string; refreshToken: string; user: unknown },
    response: Response,
  ) {
    response.cookie(REFRESH_COOKIE, session.refreshToken, {
      ...this.cookieOptions(),
      maxAge: this.durationToMilliseconds(this.config.get<string>('JWT_REFRESH_TTL', '7d')),
    });
    return { accessToken: session.accessToken, user: session.user };
  }

  private cookieOptions() {
    return {
      httpOnly: true,
      secure: this.config.get<string>('NODE_ENV') === 'production',
      sameSite: 'lax' as const,
      path: REFRESH_COOKIE_PATH,
    };
  }

  private durationToMilliseconds(value: string): number {
    const match = /^(\d+)([smhd])$/.exec(value);
    if (!match) throw new Error('JWT_REFRESH_TTL deve usar um valor como 7d.');
    const factors = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
    return Number(match[1]) * factors[match[2] as keyof typeof factors];
  }
}
