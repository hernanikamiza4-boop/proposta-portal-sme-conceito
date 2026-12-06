import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayUnique, IsArray, IsInt, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreatePostDto {
  @ApiProperty({ example: 'BENGUELA-CENTRAL' })
  @IsString()
  @MinLength(3)
  @MaxLength(32)
  code!: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(140)
  name!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  province!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  municipality!: string;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(250)
  address!: string;

  @ApiProperty({ minimum: 1, maximum: 2000 })
  @IsInt()
  @Min(1)
  @Max(2000)
  dailyCapacity!: number;
}

export class UpdatePostCapacityDto {
  @ApiProperty({ minimum: 1, maximum: 2000 })
  @IsInt()
  @Min(1)
  @Max(2000)
  dailyCapacity!: number;
}

export class AssignPostServicesDto {
  @ApiProperty({ type: [String], maxItems: 100 })
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  serviceIds!: string[];
}
