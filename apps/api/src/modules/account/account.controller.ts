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
export class AccountController {
  constructor(
    @Inject(BACKEND_RUNTIME) private readonly runtime: BackendRuntime,
  ) {}
  @Get('/minha-conta')
  async profile(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'account', 'profile', request, response);
  }
  @Post('/minha-conta/pix')
  async savePix(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'account', 'savePix', request, response);
  }
  @Post('/minha-conta')
  async saveProfile(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'account', 'saveProfile', request, response);
  }
  @Get('/minha-conta/backup')
  async backup(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'account', 'backup', request, response);
  }
}
