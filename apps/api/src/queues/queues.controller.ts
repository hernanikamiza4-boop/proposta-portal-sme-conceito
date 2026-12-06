import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { RoleCode } from '@prisma/client';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { QueuePriorityDto } from './queues.dto';
import { QueuesService } from './queues.service';

@ApiTags('Filas')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('queues')
export class QueuesController {
  constructor(private readonly queues: QueuesService) {}

  @Get('me')
  @ApiOperation({ summary: 'Consultar posição e estimativa nas filas virtuais' })
  list(@Req() request: { user: AuthenticatedUser }) {
    return this.queues.listForUser(request.user.id);
  }

  @Get('admin')
  @UseGuards(RolesGuard)
  @Roles(RoleCode.TECHNICIAN, RoleCode.POST_MANAGER, RoleCode.ADMINISTRATOR)
  @ApiQuery({ name: 'postId', required: false })
  @ApiOperation({ summary: 'Consultar filas activas para o backoffice' })
  listForStaff(@Query('postId') postId?: string) {
    return this.queues.listForStaff(postId);
  }

  @Patch(':id/priority')
  @UseGuards(RolesGuard)
  @Roles(RoleCode.POST_MANAGER, RoleCode.ADMINISTRATOR)
  @ApiOperation({ summary: 'Actualizar prioridade de uma entrada na fila' })
  setPriority(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) entryId: string,
    @Body() dto: QueuePriorityDto,
  ) {
    return this.queues.setPriority(entryId, dto.priority, request.user.id);
  }

  @Post(':id/invite')
  @UseGuards(RolesGuard)
  @Roles(RoleCode.TECHNICIAN, RoleCode.POST_MANAGER, RoleCode.ADMINISTRATOR)
  @ApiOperation({ summary: 'Convocar utente e criar notificação' })
  invite(@Req() request: { user: AuthenticatedUser }, @Param('id', ParseUUIDPipe) entryId: string) {
    return this.queues.invite(entryId, request.user.id);
  }

  @Post(':id/release')
  @UseGuards(RolesGuard)
  @Roles(RoleCode.POST_MANAGER, RoleCode.ADMINISTRATOR)
  @ApiOperation({ summary: 'Remover uma entrada da fila' })
  release(@Req() request: { user: AuthenticatedUser }, @Param('id', ParseUUIDPipe) entryId: string) {
    return this.queues.release(entryId, request.user.id);
  }
}
