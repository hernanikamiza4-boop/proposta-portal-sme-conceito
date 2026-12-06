import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsInt, IsISO8601, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class AdminAppointmentsQueryDto {
  @ApiProperty({ required: false, example: '2026-12-01' })
  @IsOptional()
  @IsDateString({ strict: true })
  date?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID()
  postId?: string;
}

export class CreateSlotDto {
  @ApiProperty()
  @IsUUID()
  postId!: string;

  @ApiProperty()
  @IsUUID()
  serviceId!: string;

  @ApiProperty({ example: '2026-12-01T08:00:00.000Z' })
  @IsISO8601()
  startsAt!: string;

  @ApiProperty({ example: '2026-12-01T08:30:00.000Z' })
  @IsISO8601()
  endsAt!: string;

  @ApiProperty({ minimum: 1, maximum: 100 })
  @IsInt()
  @Min(1)
  @Max(100)
  capacity!: number;
}

export class SlotsQueryDto {
  @ApiProperty()
  @IsUUID()
  postId!: string;

  @ApiProperty()
  @IsUUID()
  serviceId!: string;

  @ApiProperty()
  @IsISO8601()
  from!: string;

  @ApiProperty()
  @IsISO8601()
  to!: string;
}

export class BookAppointmentDto {
  @ApiProperty()
  @IsUUID()
  requestId!: string;

  @ApiProperty()
  @IsUUID()
  slotId!: string;
}

export class CancelAppointmentDto {
  @ApiProperty({ required: false, maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class RescheduleAppointmentDto {
  @ApiProperty()
  @IsUUID()
  slotId!: string;
}
