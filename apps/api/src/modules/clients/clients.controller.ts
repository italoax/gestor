import { sendPage } from '../../core/web/pageResponse.ts';
import {
  Controller,
  Get,
  Post,
  Req,
  Res,
  Inject,
  UseGuards,
  UseFilters,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ClientsService } from './clients.service.ts';
import { ClientMutationsService } from './client-mutations.service.ts';
import { ClientsAuthGuard } from './clients.guard.ts';
import { CatalogExceptionFilter } from '../catalogs/catalog.filter.ts';
import { createClientPageData } from './clientPageData.ts';
import { readClientMessageUpload } from './clientMessageUpload.ts';
interface ClientsRequest extends Request {
  session: Request['session'] & {
    user: { id: number; name: string; isAdmin?: boolean };
  };
}
@Controller()
@UseGuards(ClientsAuthGuard)
@UseFilters(CatalogExceptionFilter)
export class ClientsController {
  constructor(
    @Inject(ClientsService) private readonly clients: ClientsService,
    @Inject(ClientMutationsService)
    private readonly mutations: ClientMutationsService,
  ) {}
  @Get(['clientes', 'api/clientes'])
  async list(@Req() request: ClientsRequest, @Res() response: Response) {
    const page = {
      ...(await this.clients.list(
        request.session.user.id,
        request.query.arquivados,
        request.query,
      )),
      noticeSuccess: request.flash('modal-success'),
      noticeError: request.flash('modal-error'),
    };
    response.set('Cache-Control', 'no-store');
    if (request.path === '/api/clientes') {
      const { id, name, isAdmin } = request.session.user;
      return response.json({
        page: createClientPageData({
          ...page,
          user: { id },
          csrfToken: response.locals.csrfToken,
          releaseNoticeLoginId: response.locals.releaseNoticeLoginId,
          sessionExpiresAt: response.locals.sessionExpiresAt,
        }),
        user: { id, name, isAdmin: Boolean(isAdmin) },
        title: page.title,
        subtitle: page.subtitle,
        success: response.locals.success || [],
        error: response.locals.error || [],
      });
    }
    return sendPage(response, 'pages/clientes', page);
  }
  @Post('clientes')
  async save(@Req() request: ClientsRequest, @Res() response: Response) {
    try {
      await readClientMessageUpload(request, response);
    } catch (error) {
      request.flash('modal-error', (error as Error).message);
      return response.redirect('/clientes');
    }
    const result = await this.mutations.save(
      request.session.user.id,
      request.body ?? {},
      request.file,
    );
    for (const notice of result.notices)
      request.flash(notice.type, notice.message);
    return response.redirect(result.redirect);
  }
  @Get('clientes/:id/planos-renovacao')
  async renewalOptions(
    @Req() request: ClientsRequest,
    @Res() response: Response,
  ) {
    const result = await this.clients.renewalOptions(
      request.session.user.id,
      request.params.id,
    );
    response.set('Cache-Control', 'no-store');
    return result ? response.json(result) : response.sendStatus(404);
  }
  @Get('clientes/:id/historico')
  async history(@Req() request: ClientsRequest, @Res() response: Response) {
    const result = await this.clients.history(
      request.session.user.id,
      request.params.id,
    );
    response.set('Cache-Control', 'no-store');
    return result
      ? response.json({ ok: true, ...result })
      : response
          .status(404)
          .json({ ok: false, error: 'Cliente não encontrado.' });
  }
  @Get('api/clientes/:id/senha')
  async password(@Req() request: ClientsRequest, @Res() response: Response) {
    response.set('Cache-Control', 'private, no-store');
    const result = await this.clients.password(
      request.session.user.id,
      request.params.id,
      request.query.conta === '2' ? 2 : 1,
    );
    return result
      ? response.json(result)
      : response
          .status(404)
          .json({ ok: false, error: 'Cliente não encontrado.' });
  }
  @Get('clientes/preferencias/mensagem-pagamento')
  async preference(@Req() request: ClientsRequest, @Res() response: Response) {
    return response
      .set('Cache-Control', 'no-store')
      .json(await this.clients.paymentPreference(request.session.user.id));
  }
  @Post('clientes/preferencias/mensagem-pagamento')
  async savePreference(
    @Req() request: ClientsRequest,
    @Res() response: Response,
  ) {
    const result = await this.clients.savePaymentPreference(
      request.session.user.id,
      request.body?.mensagemId,
    );
    return response.status(result.status).json(result.data);
  }
  @Get('clientes/:id/link-pagamento')
  async link(@Req() request: ClientsRequest, @Res() response: Response) {
    const result = await this.clients.paymentLink(
      request.session.user.id,
      request.params.id,
    );
    return response
      .set('Cache-Control', 'no-store')
      .status(result.status)
      .json(result.data);
  }
}
