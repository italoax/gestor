import { Controller, Get, Post, Inject, Req, Res, UseGuards, UseFilters } from '@nestjs/common';
import type { Request, Response } from 'express';
import { NotificationsService } from '../notifications/notifications.service.ts';
import { ClientsAuthGuard } from '../clients/clients.guard.ts';
import { CatalogExceptionFilter } from '../catalogs/catalog.filter.ts';
import { ApkError } from './apkValidation.ts';

@Controller('/api/avisos/apks')
@UseGuards(ClientsAuthGuard)
@UseFilters(CatalogExceptionFilter)
export class ApkManagementController {
  constructor(@Inject(NotificationsService) private readonly service: NotificationsService) {}

  @Get()
  async list(@Req() request: Request, @Res() response: Response) {
    return response.json({ ok: true, files: await this.service.apks.list(request.session.user.id) });
  }

  @Post()
  async upload(@Req() request: Request, @Res() response: Response) {
    try {
      const file = await this.service.apks.upload(request.session.user.id, request, response);
      return response.status(201).json({ ok: true, file });
    } catch (error) {
      if (error instanceof ApkError) return response.status(error.status).json({ ok: false, error: error.message });
      throw error;
    }
  }

  @Post('/:id/substituir')
  async replace(@Req() request: Request, @Res() response: Response) {
    try {
      const file = await this.service.apks.replace(request.session.user.id, request.params.id, request, response);
      return response.status(200).json({ ok: true, file });
    } catch (error) {
      if (error instanceof ApkError) return response.status(error.status).json({ ok: false, error: error.message });
      throw error;
    }
  }

  @Post('/:id/excluir')
  async remove(@Req() request: Request, @Res() response: Response) {
    try {
      await this.service.apks.remove(request.session.user.id, request.params.id);
      return response.status(200).json({ ok: true });
    } catch (error) {
      if (error instanceof ApkError) return response.status(error.status).json({ ok: false, error: error.message });
      throw error;
    }
  }
}

@Controller()
@UseFilters(CatalogExceptionFilter)
export class ApkDownloadController {
  constructor(@Inject(NotificationsService) private readonly service: NotificationsService) {}

  @Get(['/a/:token', '/downloads/apk/:token'])
  async download(@Req() request: Request, @Res() response: Response) {
    response.set({ 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow' });
    try {
      const file = await this.service.apks.download(String(request.params.token));
      // iOS não reconhece o tipo Android e pode recusar o download; como
      // arquivo genérico o Safari salva em Arquivos normalmente.
      const appleMobile = /iPad|iPhone|iPod/.test(String(request.headers['user-agent'] || ''));
      response.type(appleMobile ? 'application/octet-stream' : file.contentType);
      return response.download(file.filePath, file.fileName, { dotfiles: 'allow' }, (error) => {
        if (error && !response.headersSent && !response.destroyed)
          response.status(404).type('text/plain').send('Este download não está disponível.');
      });
    } catch (error) {
      if (error instanceof ApkError) return response.status(error.status).type('text/plain').send(error.message);
      throw error;
    }
  }
}
