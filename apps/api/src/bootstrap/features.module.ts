import { Module } from '@nestjs/common';
import { CatalogExceptionFilter } from '../modules/catalogs/catalog.filter.ts';
import { ClientsAuthGuard } from '../modules/clients/clients.guard.ts';
import { AccountController } from '../modules/account/account.controller.ts';
import { AutomationController } from '../modules/automation/automation.controller.ts';
import { CampaignMediaFileController, CampaignMediaUploadController } from '../modules/automation/campaignMedia.controller.ts';
import { DashboardController } from '../modules/dashboard/dashboard.controller.ts';
import { LandingController } from '../modules/landing/landing.controller.ts';
import { MessagesController } from '../modules/messages/messages.controller.ts';
import { NotificationsController } from '../modules/notifications/notifications.controller.ts';
import { NotificationsService } from '../modules/notifications/notifications.service.ts';
import { ApkManagementController, ApkDownloadController } from '../modules/downloads/apk.controller.ts';
import { PaymentSettingsController } from '../modules/payments/payment-settings.controller.ts';
import { PlaceholderController } from '../modules/placeholder/placeholder.controller.ts';
import { PortalController } from '../modules/portal/portal.controller.ts';
import { PortalAuthGuard } from '../modules/portal/portal.guard.ts';
import { PushController } from '../modules/push/push.controller.ts';
import { StatusController } from '../modules/status/status.controller.ts';
import { TransactionsController } from '../modules/transactions/transactions.controller.ts';
import { WhatsappController } from '../modules/whatsapp/whatsapp.controller.ts';

// Estes controllers usam o mesmo runtime e não exportam serviços entre módulos.
// Os guards continuam aplicados em cada controller ou rota que os exige.
@Module({
  controllers: [
    AccountController, AutomationController, CampaignMediaUploadController, CampaignMediaFileController, DashboardController, LandingController,
    MessagesController, NotificationsController, ApkManagementController, ApkDownloadController,
    PaymentSettingsController, PlaceholderController, PortalController, PushController,
    StatusController, TransactionsController, WhatsappController,
  ],
  providers: [CatalogExceptionFilter, ClientsAuthGuard, PortalAuthGuard, NotificationsService],
})
export class FeaturesModule {}
