import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { RoleCode } from '@prisma/client';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateServiceDto, UpdateServiceStatusDto } from './services.dto';
import { ServicesService } from './services.service';

@ApiTags('Serviços')
@Controller('services')
export class ServicesController {
  constructor(private readonly services: ServicesService) {}

  @Get()
  @ApiOperation({ summary: 'Listar serviços disponíveis e postos associados' })
  list() {
    return this.services.list();
  }

  @Post()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(RoleCode.ADMINISTRATOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Registar um tipo de serviço' })
  create(@Req() request: { user: AuthenticatedUser }, @Body() dto: CreateServiceDto) {
    return this.services.create(dto, request.user.id);
  }

  @Patch(':id/active')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(RoleCode.ADMINISTRATOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Activar ou desactivar um serviço' })
  updateStatus(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) serviceId: string,
    @Body() dto: UpdateServiceStatusDto,
  ) {
    return this.services.updateStatus(serviceId, dto.isActive, request.user.id);
  }
}
