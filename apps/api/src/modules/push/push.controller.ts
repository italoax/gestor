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
export class PushController {
  constructor(
    @Inject(BACKEND_RUNTIME) private readonly runtime: BackendRuntime,
  ) {}
  @Get('/push/public-key')
  async publicKey(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'push', 'publicKey', request, response);
  }
  @Post('/push/subscribe')
  async subscribe(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'push', 'subscribe', request, response);
  }
  @Post('/push/unsubscribe')
  async unsubscribe(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'push', 'unsubscribe', request, response);
  }
}
