import { Module } from '@nestjs/common';
import { RequestsController } from './requests.controller';
import { RequestsService } from './requests.service';
import { DocumentStorageService } from './document-storage.service';

@Module({ controllers: [RequestsController], providers: [RequestsService, DocumentStorageService], exports: [RequestsService] })
export class RequestsModule {}
