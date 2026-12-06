import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { RoleCode } from '@prisma/client';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../auth/auth.types';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import {
  BookAppointmentDto,
  CancelAppointmentDto,
  CreateSlotDto,
  RescheduleAppointmentDto,
  SlotsQueryDto,
} from './appointments.dto';
import { AdminAppointmentsQueryDto } from './appointments.dto';
import { AppointmentsService } from './appointments.service';

@ApiTags('Agendamentos')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Get('me')
  @ApiOperation({ summary: 'Listar agendamentos do utente' })
  list(@Req() request: { user: AuthenticatedUser }) {
    return this.appointments.listForUser(request.user.id);
  }

  @Get('admin')
  @UseGuards(RolesGuard)
  @Roles(RoleCode.TECHNICIAN, RoleCode.POST_MANAGER, RoleCode.ADMINISTRATOR)
  @ApiOperation({ summary: 'Listar atendimentos do dia para o posto' })
  listForStaff(@Query() query: AdminAppointmentsQueryDto) {
    return this.appointments.listForStaff(query.date, query.postId);
  }

  @Get('slots')
  @ApiOperation({ summary: 'Consultar horários disponíveis' })
  slots(@Query() query: SlotsQueryDto) {
    return this.appointments.availableSlots(query.postId, query.serviceId, query.from, query.to);
  }

  @Post('slots')
  @UseGuards(RolesGuard)
  @Roles(RoleCode.POST_MANAGER, RoleCode.ADMINISTRATOR)
  @ApiOperation({ summary: 'Criar um horário de atendimento' })
  createSlot(@Body() dto: CreateSlotDto) {
    return this.appointments.createSlot(dto);
  }

  @Post()
  @ApiOperation({ summary: 'Reservar um horário para um pedido aprovado' })
  book(@Req() request: { user: AuthenticatedUser }, @Body() dto: BookAppointmentDto) {
    return this.appointments.book(request.user.id, dto);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancelar um agendamento e libertar a capacidade' })
  cancel(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) appointmentId: string,
    @Body() dto: CancelAppointmentDto,
  ) {
    return this.appointments.cancel(request.user.id, appointmentId, dto.reason);
  }

  @Post(':id/reschedule')
  @ApiOperation({ summary: 'Reagendar para outro horário disponível' })
  reschedule(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) appointmentId: string,
    @Body() dto: RescheduleAppointmentDto,
  ) {
    return this.appointments.reschedule(request.user.id, appointmentId, dto.slotId);
  }

  @Post(':id/complete')
  @UseGuards(RolesGuard)
  @Roles(RoleCode.TECHNICIAN, RoleCode.POST_MANAGER, RoleCode.ADMINISTRATOR)
  @ApiOperation({ summary: 'Registar atendimento concluído' })
  complete(@Req() request: { user: AuthenticatedUser }, @Param('id', ParseUUIDPipe) appointmentId: string) {
    return this.appointments.complete(appointmentId, request.user.id);
  }

  @Post(':id/no-show')
  @UseGuards(RolesGuard)
  @Roles(RoleCode.TECHNICIAN, RoleCode.POST_MANAGER, RoleCode.ADMINISTRATOR)
  @ApiOperation({ summary: 'Registar ausência e devolver pedido à fila' })
  noShow(@Req() request: { user: AuthenticatedUser }, @Param('id', ParseUUIDPipe) appointmentId: string) {
    return this.appointments.markNoShow(appointmentId, request.user.id);
  }
}
