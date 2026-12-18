import { workflowResult } from '../../core/web/workflowReply.ts';
import { legalDocuments } from '../../../../../shared/legalDocuments.ts';
import { supplierIdentity } from '../../../../../shared/consumerSupport.ts';
export function createLandingWorkflow({
  recordTermsAcceptance,
}: Record<string, any> = {}) {
  return {
    termsInfo: (input) =>
      workflowResult(input, async (reply) => {
        reply.set('Cache-Control', 'no-store');
        reply.json({
          csrfToken: input.locals.csrfToken,
          termsVersion: legalDocuments.termsVersion,
          privacyVersion: legalDocuments.privacyVersion,
        });
      }),
    acceptTerms: (input) =>
      workflowResult(input, async (reply) => {
        reply.set('Cache-Control', 'no-store');
        try {
          if (!recordTermsAcceptance) throw new Error('Registro indisponível.');
          const result = await recordTermsAcceptance(input.body);
          reply.status(result.status).json(result.data);
        } catch {
          reply.status(503).json({
            ok: false,
            error:
              'Não foi possível registrar seu aceite. Tente novamente antes de continuar.',
          });
        }
      }),
    alias: (input) =>
      workflowResult(input, async (reply) => {
        reply.redirect(301, '/');
      }),
    home: (input) =>
      workflowResult(input, async (reply) => {
        const phone = (
          process.env.IX_STREAMING_WHATSAPP ?? '5531982453768'
        ).replace(/\D/g, '');
        const contact = /^\d{10,15}$/.test(phone) ? phone : '';
        const contactUrl = (price) =>
          contact
            ? `https://wa.me/${contact}?text=${encodeURIComponent(
                price
                  ? `Olá! Quero conhecer o plano de R$ ${price}/mês da IXTV Streaming.`
                  : 'Olá! Quero conhecer os planos da IXTV Streaming.',
              )}`
            : '#contato';
        reply.render('pages/ix-streaming', {
          contactReady: Boolean(contact),
          contactUrl,
          legalDocuments,
          supplier: supplierIdentity(),
        });
      }),
  };
}
