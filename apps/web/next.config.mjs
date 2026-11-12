import { fileURLToPath } from 'node:url';
// Configuração em JavaScript para dispensar o compilador SWC na inicialização.
export default {
  poweredByHeader: false,
  devIndicators: false,
  productionBrowserSourceMaps: false,
  ...(process.env.GESTOR_COMPACT_LOGS === 'true'
    ? {
        logging: {
          incomingRequests: false,
          browserToTerminal: 'warn',
        },
      }
    : {}),
  // A hospedagem compartilha CPUs; evite criar 27 processos de compilação.
  experimental: { cpus: 2, proxyClientMaxBodySize: '110mb' },
  turbopack: { root: fileURLToPath(new URL('../../', import.meta.url)) },
  // O proxy já separou APIs, arquivos e páginas desconhecidas. As páginas
  // públicas são resolvidas primeiro; as do painel mantêm a URL sem /panel.
  async rewrites() {
    return {
      fallback: [{ source: '/:path*', destination: '/panel/:path*' }],
    };
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
          ...(process.env.NODE_ENV === 'production'
            ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }]
            : []),
        ],
      },
    ];
  },
};
