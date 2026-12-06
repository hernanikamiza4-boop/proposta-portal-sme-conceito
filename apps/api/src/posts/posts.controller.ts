import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { RoleCode } from '@prisma/client';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AssignPostServicesDto, CreatePostDto, UpdatePostCapacityDto } from './posts.dto';
import { PostsService } from './posts.service';

@ApiTags('Postos')
@Controller('posts')
export class PostsController {
  constructor(private readonly posts: PostsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar postos de atendimento ativos' })
  @ApiQuery({ name: 'province', required: false })
  list(@Query('province') province?: string) {
    return this.posts.list(province);
  }

  @Post()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(RoleCode.ADMINISTRATOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Registar um posto de atendimento' })
  create(@Req() request: { user: AuthenticatedUser }, @Body() dto: CreatePostDto) {
    return this.posts.create(dto, request.user.id);
  }

  @Patch(':id/capacity')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(RoleCode.POST_MANAGER, RoleCode.ADMINISTRATOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Actualizar capacidade diária do posto' })
  updateCapacity(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) postId: string,
    @Body() dto: UpdatePostCapacityDto,
  ) {
    return this.posts.updateCapacity(postId, dto.dailyCapacity, request.user.id);
  }

  @Patch(':id/services')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(RoleCode.ADMINISTRATOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Associar serviços activos a um posto de atendimento' })
  assignServices(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) postId: string,
    @Body() dto: AssignPostServicesDto,
  ) {
    return this.posts.assignServices(postId, dto, request.user.id);
  }
}
