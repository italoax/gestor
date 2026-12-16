// Dados selecionados para as páginas de clientes e testes no Next.
import { minifiedStylePath } from '../../../../../shared/assetPaths.ts';

const privateFields = new Set([
  'idPainel',
  'id_painel',
  'sigmaCustomerId',
  'sigma_customer_id',
  'senha',
  'senha_enc',
  'senhaEnc',
  'portal_hash',
  'password_hash',
  'passwordHash',
  'credenciais',
  'access_token',
  'secret_key',
  'mp_access_token',
]);
function publicClientData(value) {
  if (Array.isArray(value)) return value.map(publicClientData);
  if (!value || typeof value !== 'object' || value instanceof Date)
    return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !privateFields.has(key))
      .map(([key, item]) => {
        if (key === 'plano_adicional' && typeof item === 'string') {
          try {
            return [key, JSON.stringify(publicClientData(JSON.parse(item)))];
          } catch {
            return [key, null];
          }
        }
        return [key, publicClientData(item)];
      }),
  );
}
export function createClientPageData(
  locals,
  { now = new Date() }: Record<string, any> = {},
) {
  return JSON.parse(
    JSON.stringify({
      clientes: (locals.clientes || []).map(publicClientData),
      planos: (locals.planos || []).map(
        ({ id, nome, ativo, creditoGastos, periodo, tipo }) => ({
          id,
          nome,
          ativo,
          creditoGastos,
          periodo,
          tipo,
        }),
      ),
      servidores: (locals.servidores || []).map(({ id, nome, valorCred }) => ({
        id,
        nome,
        valorCred,
      })),
      mensagens: (locals.mensagens || []).map(({ id, titulo, mensagem }) => ({
        id,
        titulo,
        mensagem,
      })),
      dispositivos: (locals.dispositivos || []).map((item) =>
        typeof item === 'string' ? item : item.nome,
      ),
      aplicativos: (locals.aplicativos || []).map((item) =>
        typeof item === 'string' ? item : item.nome,
      ),
      renovacoesPendentes: locals.renovacoesPendentes || [],
      // Opções de "Indicado por": só id e nome.
      indicadores: (locals.indicadores || []).map(({ id, nome }) => ({ id, nome })),
      noticeSuccess: locals.noticeSuccess || [],
      noticeError: locals.noticeError || [],
      csrfToken: locals.csrfToken || '',
      clientStylesheet:
        locals.assetUrl?.('/assets/css/native-clients.css') ||
        (process.env.NODE_ENV === 'production'
          ? minifiedStylePath('/assets/css/native-clients.css')
          : '/assets/css/native-clients.css'),
      releaseNoticeLoginId: locals.releaseNoticeLoginId || undefined,
      sessionExpiresAt: Number.isFinite(locals.sessionExpiresAt)
        ? locals.sessionExpiresAt
        : undefined,
      verArquivados: Boolean(locals.verArquivados),
      verTestes: Boolean(locals.verTestes),
      paginacao: locals.paginacao,
      filterQuery: locals.filterQuery,
      savedFiltersKey: locals.user?.id
        ? `gestor:client-queries:${locals.user.id}`
        : undefined,
      now: now.toISOString(),
    }),
  );
}
