import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller.ts';
import { NotificationsService } from './notifications.service.ts';
import { ApkManagementController, ApkDownloadController } from './apk.controller.ts';
import { CatalogExceptionFilter } from '../../catalogs/catalog.filter.ts';
import { ClientsAuthGuard } from '../../clients/clients.guard.ts';

@Module({
  controllers: [NotificationsController, ApkManagementController, ApkDownloadController],
  providers: [NotificationsService, CatalogExceptionFilter, ClientsAuthGuard],
})
export class NotificationsModule {}
