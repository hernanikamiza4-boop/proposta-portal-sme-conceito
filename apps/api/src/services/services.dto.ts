import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { ServiceCategory } from '@prisma/client';

export class CreateServiceDto {
  @ApiProperty({ example: 'PASSAPORTE-ORDINARIO' })
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  code!: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ enum: ServiceCategory })
  @IsEnum(ServiceCategory)
  category!: ServiceCategory;

  @ApiProperty({ minimum: 0, maximum: 100000000 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000000)
  fee!: number;

  @ApiProperty({ minimum: 5, maximum: 480, default: 15 })
  @IsInt()
  @Min(5)
  @Max(480)
  estimatedDurationMinutes = 15;
}

export class UpdateServiceStatusDto {
  @ApiProperty()
  @IsBoolean()
  isActive!: boolean;
}
