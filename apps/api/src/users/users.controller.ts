import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { RoleCode } from '@prisma/client';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ListUsersQueryDto, UpdateUserPostsDto, UpdateUserRolesDto, UpdateUserStatusDto } from './users.dto';
import { UsersService } from './users.service';

@ApiTags('Utilizadores')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(RoleCode.ADMINISTRATOR)
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'Pesquisar e paginar utilizadores' })
  list(@Query() query: ListUsersQueryDto) {
    return this.users.list(query);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Activar ou desactivar uma conta' })
  updateStatus(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) userId: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.users.updateStatus(userId, dto.isActive, request.user.id);
  }

  @Patch(':id/roles')
  @ApiOperation({ summary: 'Actualizar roles de um utilizador' })
  updateRoles(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) userId: string,
    @Body() dto: UpdateUserRolesDto,
  ) {
    return this.users.updateRoles(userId, dto.roles, request.user.id);
  }

  @Patch(':id/posts')
  @ApiOperation({ summary: 'Actualizar postos atribuídos ao utilizador' })
  updatePosts(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) userId: string,
    @Body() dto: UpdateUserPostsDto,
  ) {
    return this.users.updatePosts(userId, dto.postIds, request.user.id);
  }
}
