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
export class WhatsappController {
  constructor(
    @Inject(BACKEND_RUNTIME) private readonly runtime: BackendRuntime,
  ) {}
  @Get('/whatsapp')
  async list(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'whatsapp', 'list', request, response);
  }
  @Post('/whatsapp')
  async change(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'whatsapp', 'change', request, response);
  }
  @Get('/whatsapp/status')
  async status(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'whatsapp', 'status', request, response);
  }
  @Post('/whatsapp/device/:id/:op')
  async device(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'whatsapp', 'device', request, response);
  }
}
