import { publicSiteFacts } from '../../../../shared/publicSiteFacts.ts';

const toolFacts = {
  plans: publicSiteFacts.plans,
  compatibility: publicSiteFacts.plans.map((plan) => ({
    plan: plan.name,
    compatibility: plan.summary,
  })),
  trials: {
    androidPlan: 'Teste de 3 dias, se nunca foi instalado no aparelho.',
    multidispositivosPlan: 'Teste de 4 horas.',
    request: 'Solicite o teste pelo WhatsApp.',
  },
  faqs: publicSiteFacts.faqs,
  company: {
    name: 'IX Streaming',
    website: 'https://ixstreaming.com.br/',
    about: 'https://ixstreaming.com.br/sobre',
    instagram: 'https://www.instagram.com/ixstreaming/',
  },
  contact: {
    page: 'https://ixstreaming.com.br/contato',
    email: 'suporte@ixstreaming.com.br',
    whatsapp: 'https://ixstreaming.com.br/#atendimento',
  },
  legal: {
    privacy: 'https://ixstreaming.com.br/politica-de-privacidade',
    terms: 'https://ixstreaming.com.br/termos-de-uso',
  },
} as const;

export function registerSiteInformationTool() {
  const controller = new AbortController();
  const documentContext = (
    document as unknown as {
      modelContext?: {
        registerTool: (tool: unknown, options?: { signal?: AbortSignal }) => unknown;
      };
    }
  ).modelContext;
  const navigatorContext = (
    navigator as unknown as {
      modelContext?: {
        registerTool: (tool: unknown, options?: { signal?: AbortSignal }) => unknown;
      };
    }
  ).modelContext;
  const modelContext = documentContext || navigatorContext;
  if (typeof modelContext?.registerTool !== 'function') return;

  const registration = modelContext.registerTool({
    name: 'ixstreaming_get_public_information',
    description:
      'Consulta informações públicas da IX Streaming sobre planos, compatibilidade, testes, contato e documentos legais.',
    inputSchema: {
      type: 'object',
      properties: {
        topic: {
          type: 'string',
          description: 'Assunto da informação que você procura.',
          enum: [
            'plans',
            'compatibility',
            'trials',
            'faqs',
            'company',
            'contact',
            'legal',
          ],
        },
      },
      required: ['topic'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
    execute({ topic }: { topic: keyof typeof toolFacts }) {
      return toolFacts[topic] ?? { error: 'Assunto não encontrado.' };
    },
  }, { signal: controller.signal });
  void Promise.resolve(registration).catch(() => {});
  return () => controller.abort();
}
