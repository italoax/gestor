import {
  Controller,
  Get,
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
export class DashboardController {
  constructor(
    @Inject(BACKEND_RUNTIME) private readonly runtime: BackendRuntime,
  ) {}
  @Get('/dashboard')
  async overview(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'dashboard', 'overview', request, response);
  }
  @Get('/api/dashboard/pendencias')
  async attention(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'dashboard', 'attention', request, response);
  }
}
