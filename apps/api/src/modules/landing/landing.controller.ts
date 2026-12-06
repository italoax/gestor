import {
  Controller,
  Get,
  Post,
  Inject,
  Req,
  Res,
  UseFilters,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { CatalogExceptionFilter } from '../catalogs/catalog.filter.ts';
import { BACKEND_RUNTIME, type BackendRuntime } from '../../bootstrap/runtime.ts';
import { sendFeatureResponse } from '../../core/workflow/workflow.http.ts';
@Controller()
@UseFilters(CatalogExceptionFilter)
export class LandingController {
  constructor(
    @Inject(BACKEND_RUNTIME) private readonly runtime: BackendRuntime,
  ) {}
  @Get('/api/termos/aceite')
  async termsInfo(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'landing', 'termsInfo', request, response);
  }
  @Post('/api/termos/aceite')
  async acceptTerms(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'landing', 'acceptTerms', request, response);
  }
  @Get('/ix-streaming')
  async alias(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'landing', 'alias', request, response);
  }
  @Get('/')
  async home(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'landing', 'home', request, response);
  }
}
