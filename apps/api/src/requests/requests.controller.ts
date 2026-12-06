import {
  Body,
  BadRequestException,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '@nestjs/passport';
import { ApiConsumes } from '@nestjs/swagger';
import { RoleCode } from '@prisma/client';
import { Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AuthenticatedUser } from '../auth/auth.types';
import { CreateRequestDto, RejectRequestDto, RequestDocumentsDto } from './requests.dto';
import { RequestsService } from './requests.service';
import { UploadedDocumentFile } from './document-storage.service';

@ApiTags('Pedidos')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('requests')
export class RequestsController {
  constructor(private readonly requests: RequestsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar os pedidos do utente autenticado' })
  list(@Req() request: { user: AuthenticatedUser }) {
    return this.requests.listForUser(request.user.id);
  }

  @Get('admin')
  @UseGuards(RolesGuard)
  @Roles(RoleCode.TECHNICIAN, RoleCode.POST_MANAGER, RoleCode.ADMINISTRATOR)
  @ApiOperation({ summary: 'Listar pedidos para análise administrativa' })
  listForStaff(@Query('status') status?: string) {
    return this.requests.listForStaff(status);
  }

  @Post()
  @ApiOperation({ summary: 'Criar um pedido em rascunho' })
  create(@Req() request: { user: AuthenticatedUser }, @Body() dto: CreateRequestDto) {
    return this.requests.create(request.user.id, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Consultar um pedido e respetiva timeline' })
  detail(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) requestId: string,
  ) {
    return this.requests.detailForUser(request.user.id, requestId);
  }

  @Post(':id/documents')
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    fileFilter: (_request, file, callback) => {
      const allowed = ['application/pdf', 'image/jpeg', 'image/png'].includes(file.mimetype);
      callback(allowed ? null : new BadRequestException('Formato inválido. Envie PDF, JPEG ou PNG.'), allowed);
    },
  }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Anexar documento PDF, JPEG ou PNG (máximo 10 MB)' })
  uploadDocument(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) requestId: string,
    @UploadedFile() file: UploadedDocumentFile,
  ) {
    return this.requests.uploadDocument(request.user.id, requestId, file);
  }

  @Post(':id/resubmit-documents')
  @ApiOperation({ summary: 'Reenviar documentos solicitados para análise' })
  resubmitDocuments(@Req() request: { user: AuthenticatedUser }, @Param('id', ParseUUIDPipe) requestId: string) {
    return this.requests.resubmitDocuments(request.user.id, requestId);
  }

  @Get('documents/:documentId/content')
  @ApiOperation({ summary: 'Transferir um documento do próprio pedido' })
  async downloadDocument(
    @Req() request: { user: AuthenticatedUser },
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const document = await this.requests.downloadDocument(request.user.id, documentId);
    response.set({
      'Content-Type': document.mimeType,
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(document.originalName)}`,
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(document.content);
  }

  @Post(':id/submit')
  @ApiOperation({ summary: 'Submeter o pedido e gerar referência RUPE simulada' })
  submit(@Req() request: { user: AuthenticatedUser }, @Param('id', ParseUUIDPipe) requestId: string) {
    return this.requests.submit(request.user.id, requestId);
  }

  @Post(':id/pay-simulated')
  @ApiOperation({ summary: 'Confirmar pagamento de demonstração' })
  pay(@Req() request: { user: AuthenticatedUser }, @Param('id', ParseUUIDPipe) requestId: string) {
    return this.requests.simulatePayment(request.user.id, requestId);
  }

  @Post(':id/start-review')
  @UseGuards(RolesGuard)
  @Roles(RoleCode.TECHNICIAN, RoleCode.POST_MANAGER, RoleCode.ADMINISTRATOR)
  startReview(@Req() request: { user: AuthenticatedUser }, @Param('id', ParseUUIDPipe) requestId: string) {
    return this.requests.startReview(requestId, request.user.id, request.user.roles);
  }

  @Post(':id/approve')
  @UseGuards(RolesGuard)
  @Roles(RoleCode.TECHNICIAN, RoleCode.POST_MANAGER, RoleCode.ADMINISTRATOR)
  approve(@Req() request: { user: AuthenticatedUser }, @Param('id', ParseUUIDPipe) requestId: string) {
    return this.requests.approve(requestId, request.user.id, request.user.roles);
  }

  @Post(':id/request-documents')
  @UseGuards(RolesGuard)
  @Roles(RoleCode.TECHNICIAN, RoleCode.POST_MANAGER, RoleCode.ADMINISTRATOR)
  @ApiOperation({ summary: 'Solicitar documentos e notificar o utente' })
  requestDocuments(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) requestId: string,
    @Body() dto: RequestDocumentsDto,
  ) {
    return this.requests.requestDocuments(requestId, request.user.id, dto.message, request.user.roles);
  }

  @Post(':id/reject')
  @UseGuards(RolesGuard)
  @Roles(RoleCode.TECHNICIAN, RoleCode.POST_MANAGER, RoleCode.ADMINISTRATOR)
  reject(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) requestId: string,
    @Body() dto: RejectRequestDto,
  ) {
    return this.requests.reject(requestId, request.user.id, dto.reason, request.user.roles);
  }
}
