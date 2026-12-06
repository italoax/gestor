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
import { callFeatureWorkflow, workflowInput, sendFeatureResponse } from '../../core/workflow/workflow.http.ts';
import { PortalAuthGuard } from './portal.guard.ts';
import { servePortalSession } from './portalSessionStream.ts';
@Controller()
@UseFilters(CatalogExceptionFilter)
export class PortalController {
  constructor(
    @Inject(BACKEND_RUNTIME) private readonly runtime: BackendRuntime,
  ) {}
  @Get('/area-cliente/sessao')
  async session(@Req() request: Request, @Res() response: Response) {
    return servePortalSession(request, response, () =>
      callFeatureWorkflow(this.runtime, 'portal', 'authorize', workflowInput(request, response)),
    );
  }
  @Get('/area-cliente/login')
  async loginPage(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'portal', 'loginPage', request, response);
  }
  @Post('/area-cliente/login')
  async login(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'portal', 'login', request, response);
  }
  @Post('/area-cliente/sair')
  async logout(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'portal', 'logout', request, response);
  }
  @Get('/area-cliente')
  @UseGuards(PortalAuthGuard)
  async home(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'portal', 'home', request, response);
  }
  @Post('/area-cliente/renovar')
  @UseGuards(PortalAuthGuard)
  async renew(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'portal', 'renew', request, response);
  }
  @Get('/area-cliente/renovacoes')
  @UseGuards(PortalAuthGuard)
  async renewalStatus(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'portal', 'renewalStatus', request, response);
  }
  @Get('/acessos-clientes')
  @UseGuards(ClientsAuthGuard)
  async accesses(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'portal', 'accesses', request, response);
  }
  @Post('/acessos-clientes')
  @UseGuards(ClientsAuthGuard)
  async changeAccess(@Req() request: Request, @Res() response: Response) {
    await sendFeatureResponse(this.runtime, 'portal', 'changeAccess', request, response);
  }
}
