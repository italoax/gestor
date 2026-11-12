import { Module } from '@nestjs/common';
import { CatalogExceptionFilter } from '../catalogs/catalog.filter.ts';
import { ClientsAuthGuard } from '../clients/clients.guard.ts';
import { AccountController } from './account/account.controller.ts';
import { AutomationController } from './automation/automation.controller.ts';
import { DashboardController } from './dashboard/dashboard.controller.ts';
import { LandingController } from './landing/landing.controller.ts';
import { MessagesController } from './messages/messages.controller.ts';
import { NotificationsController } from './notifications/notifications.controller.ts';
import { NotificationsService } from './notifications/notifications.service.ts';
import { ApkManagementController, ApkDownloadController } from './notifications/apk.controller.ts';
import { PaymentSettingsController } from './payment-settings/payment-settings.controller.ts';
import { PlaceholderController } from './placeholder/placeholder.controller.ts';
import { PortalController } from './portal/portal.controller.ts';
import { PortalAuthGuard } from './portal/portal.guard.ts';
import { PushController } from './push/push.controller.ts';
import { StatusController } from './status/status.controller.ts';
import { TransactionsController } from './transactions/transactions.controller.ts';
import { WhatsappController } from './whatsapp/whatsapp.controller.ts';

// Estes controllers usam o mesmo runtime e não exportam serviços entre módulos.
// Os guards continuam aplicados em cada controller ou rota que os exige.
@Module({
  controllers: [
    AccountController, AutomationController, DashboardController, LandingController,
    MessagesController, NotificationsController, ApkManagementController, ApkDownloadController,
    PaymentSettingsController, PlaceholderController, PortalController, PushController,
    StatusController, TransactionsController, WhatsappController,
  ],
  providers: [CatalogExceptionFilter, ClientsAuthGuard, PortalAuthGuard, NotificationsService],
})
export class FeaturesModule {}
