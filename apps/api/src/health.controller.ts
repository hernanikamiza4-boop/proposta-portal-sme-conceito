import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('Sistema')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'Verificar disponibilidade da API' })
  getHealth() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }
}
