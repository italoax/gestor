import {
  Controller,
  Get,
  Post,
  Inject,
  Req,
  Res,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { CatalogExceptionFilter } from '../catalogs/catalog.filter.ts';
import { ClientsAuthGuard } from '../clients/clients.guard.ts';
import { BACKEND_RUNTIME, type BackendRuntime } from '../../bootstrap/runtime.ts';
import { sendFeatureResponse } from '../../core/workflow/workflow.http.ts';
@Controller()
@UseFilters(CatalogExceptionFilter)
@UseGuards(ClientsAuthGuard)
export class PaymentSettingsController {
  constructor(
    @Inject(BACKEND_RUNTIME) private readonly runtime: BackendRuntime,
  ) {}
  @Get('/integracao-pagamento')
  async list(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'payment-settings', 'list', request, response);
  }
  @Post('/integracao-pagamento')
  async change(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'payment-settings', 'change', request, response);
  }
}
