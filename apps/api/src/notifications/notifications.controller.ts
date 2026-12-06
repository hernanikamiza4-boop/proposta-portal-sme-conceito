import { Controller, Get, Param, ParseUUIDPipe, Patch, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { NotificationsService } from './notifications.service';

@ApiTags('Notificações')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar notificações do utente autenticado' })
  list(@Req() request: { user: AuthenticatedUser }) {
    return this.notifications.list(request.user.id);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Marcar uma notificação como lida' })
  markRead(@Req() request: { user: AuthenticatedUser }, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.markRead(request.user.id, id);
  }

  @Patch('read-all')
  @ApiOperation({ summary: 'Marcar todas as notificações como lidas' })
  markAllRead(@Req() request: { user: AuthenticatedUser }) {
    return this.notifications.markAllRead(request.user.id);
  }
}
