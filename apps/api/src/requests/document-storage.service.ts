import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { PrismaService } from '../database/prisma.service';

const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
const ENVELOPE_PREFIX = Buffer.from('SMEDOC01');
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const MIME_EXTENSIONS: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
};

export interface UploadedDocumentFile {
  buffer: Buffer;
  size: number;
  mimetype: string;
  originalname: string;
}

@Injectable()
export class DocumentStorageService {
  private readonly storageRoot: string;
  private readonly encryptionKey: Buffer;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.storageRoot = resolve(config.get<string>('DOCUMENT_STORAGE_PATH', '.local-storage/request-documents'));
    const encodedKey = config.get<string>('DOCUMENT_STORAGE_ENCRYPTION_KEY')?.trim();
    if (!encodedKey) throw new Error('DOCUMENT_STORAGE_ENCRYPTION_KEY é obrigatória para proteger documentos.');
    this.encryptionKey = Buffer.from(encodedKey, 'base64');
    if (this.encryptionKey.length !== 32) {
      throw new Error('DOCUMENT_STORAGE_ENCRYPTION_KEY deve ser uma chave Base64 de 32 bytes.');
    }
  }

  async upload(userId: string, requestId: string, file?: UploadedDocumentFile) {
    if (!file?.buffer?.length) throw new BadRequestException('Seleccione um ficheiro não vazio.');
    if (file.size > MAX_DOCUMENT_BYTES) throw new BadRequestException('O ficheiro excede o limite de 10 MB.');
    const extension = MIME_EXTENSIONS[file.mimetype];
    if (!extension || this.detectMime(file.buffer) !== file.mimetype) {
      throw new BadRequestException('Formato inválido. Envie PDF, JPEG ou PNG válido.');
    }

    const request = await this.prisma.request.findFirst({
      where: {
        id: requestId,
        ownerId: userId,
        deletedAt: null,
        status: { in: ['DRAFT', 'DOCUMENTS_REQUESTED'] },
      },
      select: { id: true },
    });
    if (!request) throw new NotFoundException('Pedido não encontrado ou sem envio de documentos activo.');

    const storageKey = `${randomUUID()}${extension}`;
    const storagePath = this.filePath(storageKey);
    const originalName = basename(file.originalname).replace(/[^A-Za-z0-9._ -]/g, '_').slice(0, 255) || `documento${extension}`;
    const checksum = createHash('sha256').update(file.buffer).digest('hex');

    await mkdir(this.storageRoot, { recursive: true });
    await writeFile(storagePath, this.encrypt(file.buffer), { flag: 'wx', mode: 0o600 });
    try {
      const document = await this.prisma.$transaction(async (transaction) => {
        const created = await transaction.requestDocument.create({
          data: {
            requestId,
            uploadedById: userId,
            storageKey,
            originalName,
            mimeType: file.mimetype,
            sizeBytes: BigInt(file.size),
            checksum,
          },
          select: { id: true, originalName: true, mimeType: true, sizeBytes: true, checksum: true, createdAt: true },
        });
        await transaction.auditLog.create({
          data: { actorId: userId, action: 'REQUEST_DOCUMENT_UPLOADED', entity: 'RequestDocument', entityId: created.id, metadata: { requestId, sizeBytes: file.size, mimeType: file.mimetype } },
        });
        return created;
      });
      return { ...document, sizeBytes: document.sizeBytes.toString() };
    } catch (error) {
      await rm(storagePath, { force: true });
      throw error;
    }
  }

  async download(userId: string, documentId: string) {
    const document = await this.prisma.requestDocument.findFirst({
      where: { id: documentId, request: { ownerId: userId, deletedAt: null } },
      select: { storageKey: true, originalName: true, mimeType: true },
    });
    if (!document) throw new NotFoundException('Documento não encontrado.');
    try {
      const encryptedContent = await readFile(this.filePath(document.storageKey));
      return { ...document, content: this.decrypt(encryptedContent) };
    } catch {
      throw new NotFoundException('O ficheiro já não está disponível.');
    }
  }

  private encrypt(content: Buffer): Buffer {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    const ciphertext = Buffer.concat([cipher.update(content), cipher.final()]);
    return Buffer.concat([ENVELOPE_PREFIX, iv, cipher.getAuthTag(), ciphertext]);
  }

  private decrypt(envelope: Buffer): Buffer {
    const headerBytes = ENVELOPE_PREFIX.length + IV_BYTES + AUTH_TAG_BYTES;
    if (envelope.length <= headerBytes || !envelope.subarray(0, ENVELOPE_PREFIX.length).equals(ENVELOPE_PREFIX)) {
      throw new Error('Formato de documento cifrado inválido.');
    }

    const ivStart = ENVELOPE_PREFIX.length;
    const tagStart = ivStart + IV_BYTES;
    const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey, envelope.subarray(ivStart, tagStart));
    decipher.setAuthTag(envelope.subarray(tagStart, headerBytes));
    return Buffer.concat([decipher.update(envelope.subarray(headerBytes)), decipher.final()]);
  }

  private filePath(storageKey: string): string {
    const fileName = basename(storageKey);
    if (fileName !== storageKey || fileName === '.' || fileName === '..') {
      throw new NotFoundException('Documento não encontrado.');
    }
    return resolve(this.storageRoot, fileName);
  }

  private detectMime(buffer: Buffer): string | null {
    if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
    if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
    if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
    return null;
  }
}
