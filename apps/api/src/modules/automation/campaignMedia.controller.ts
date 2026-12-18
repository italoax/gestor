import { Controller, Get, Post, Req, Res, UseFilters, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { CatalogExceptionFilter } from '../catalogs/catalog.filter.ts';
import { ClientsAuthGuard } from '../clients/clients.guard.ts';
import { CampaignMediaError, campaignMediaStore } from './campaignMedia.ts';

@Controller('/api/automacao/midia')
@UseGuards(ClientsAuthGuard)
@UseFilters(CatalogExceptionFilter)
export class CampaignMediaUploadController {
  @Post()
  async upload(@Req() request: Request, @Res() response: Response) {
    const userId = request.session.user.id;
    try {
      const midia = await campaignMediaStore.receive(userId, request, response);
      void campaignMediaStore.clean(userId).catch((error) =>
        console.warn('[envios] limpeza de anexos falhou:', error?.code || error?.message));
      return response.status(201).json({ ok: true, midia });
    } catch (error) {
      if (error instanceof CampaignMediaError)
        return response.status(error.status).json({ ok: false, error: error.message });
      throw error;
    }
  }
}

@Controller('/envios/midia')
@UseFilters(CatalogExceptionFilter)
export class CampaignMediaFileController {
  // Sem login: o serviço do WhatsApp baixa por aqui. O nome é aleatório.
  @Get('/:userId/:arquivo')
  async file(@Req() request: Request, @Res() response: Response) {
    response.set({ 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow' });
    try {
      const file = await campaignMediaStore.open(Number(request.params.userId), String(request.params.arquivo));
      response.type(file.contentType);
      return response.sendFile(file.filePath, { dotfiles: 'allow', cacheControl: false }, (error) => {
        if (error && !response.headersSent && !response.destroyed)
          response.status(404).type('text/plain').send('Este arquivo não está disponível.');
      });
    } catch (error) {
      if (error instanceof CampaignMediaError)
        return response.status(error.status).type('text/plain').send(error.message);
      throw error;
    }
  }
}
