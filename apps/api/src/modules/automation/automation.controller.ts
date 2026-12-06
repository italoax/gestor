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
export class AutomationController {
  constructor(
    @Inject(BACKEND_RUNTIME) private readonly runtime: BackendRuntime,
  ) {}
  @Get('/api/automacao/status')
  async status(@Res() response: Response) {
    if (!this.runtime.schedulerStatus) throw new Error('Scheduler status unavailable.');
    response.set('Cache-Control', 'no-store').json(await this.runtime.schedulerStatus());
  }
  @Get('/automacao')
  async list(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'automation', 'list', request, response);
  }
  @Get('/api/automacao/central')
  async monitor(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'automation', 'monitor', request, response);
  }
  @Post('/automacao')
  async change(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'automation', 'change', request, response);
  }
  @Post('/api/automacao/previa')
  async preview(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'automation', 'preview', request, response);
  }
  @Get('/automacao/regra/:id/recebedores')
  async recipients(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'automation', 'recipients', request, response);
  }
  @Get('/automacao/clientes')
  async clients(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'automation', 'clients', request, response);
  }
}
