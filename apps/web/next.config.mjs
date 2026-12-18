import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';

// O servidor de dev escuta em 0.0.0.0; libera os IPs desta máquina na rede
// para que o celular carregue os arquivos de desenvolvimento do Next.
const lanAddresses = () =>
  Object.values(networkInterfaces())
    .flat()
    .filter((net) => net && net.family === 'IPv4')
    .map((net) => net.address);

// Configuração em JavaScript para dispensar o compilador SWC na inicialização.
export default {
  ...(process.env.NODE_ENV === 'production'
    ? {}
    : { allowedDevOrigins: lanAddresses() }),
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
  // Cada deploy compila numa pasta nova, então o cache em disco (~160 MB em
  // .next/cache) nunca é reaproveitado. Em produção ele fica só na memória.
  webpack(config, { dev }) {
    if (config.cache && !dev) config.cache = Object.freeze({ type: 'memory' });
    return config;
  },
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
