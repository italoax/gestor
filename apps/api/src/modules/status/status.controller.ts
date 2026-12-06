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
export class StatusController {
  constructor(
    @Inject(BACKEND_RUNTIME) private readonly runtime: BackendRuntime,
  ) {}
  @Get('/status/:id/imagem')
  async image(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'status', 'image', request, response);
  }
  @Get('/status/historico')
  async history(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'status', 'history', request, response);
  }
  @Get('/status')
  async list(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'status', 'list', request, response);
  }
  @Post('/status')
  async change(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'status', 'change', request, response);
  }
}
