import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import { RoleCode } from '@prisma/client';

export class ListUsersQueryDto {
  @ApiProperty({ required: false, minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiProperty({ required: false, minimum: 1, maximum: 100, default: 25 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 25;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  search?: string;
}

export class UpdateUserStatusDto {
  @ApiProperty()
  @IsBoolean()
  isActive!: boolean;
}

export class UpdateUserRolesDto {
  @ApiProperty({ enum: RoleCode, isArray: true, maxItems: 4 })
  @IsArray()
  @ArrayMaxSize(4)
  @ArrayUnique()
  @IsEnum(RoleCode, { each: true })
  roles!: RoleCode[];
}

export class UpdateUserPostsDto {
  @ApiProperty({ description: 'IDs dos postos atribuídos ao utilizador', type: [String] })
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @IsUUID('4', { each: true })
  @ArrayMaxSize(100)
  postIds!: string[];
}
