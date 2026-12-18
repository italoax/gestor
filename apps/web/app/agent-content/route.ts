const content = `# IXTV Streaming

IXTV Streaming oferece planos de TV online. Consulte a página inicial para ver os planos e dispositivos compatíveis disponíveis no momento.

## Atendimento

- Página de contato: https://ixstreaming.com.br/contato
- Sobre a empresa: https://ixstreaming.com.br/sobre
- Aparelhos compatíveis e plano indicado para cada um: https://ixstreaming.com.br/aparelhos
- E-mail: suporte@ixstreaming.com.br
- WhatsApp: https://ixstreaming.com.br/#atendimento
- Atendimento online; a empresa não tem endereço comercial para atendimento presencial.

## Informações legais

- [Política de Privacidade](https://ixstreaming.com.br/politica-de-privacidade)
- [Termos de Uso](https://ixstreaming.com.br/termos-de-uso)

## Site

- Página inicial: https://ixstreaming.com.br/
- Idioma: português do Brasil
`;

export function GET() {
  return new Response(content, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      Vary: 'Accept',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
