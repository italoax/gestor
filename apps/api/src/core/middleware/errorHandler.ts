import { sendPage } from '../web/pageResponse.ts';
import { safeError } from '../security/safeError.ts';
import { reportError } from '../lib/errorSink.ts';
export function createErrorHandler(nodeEnv) {
  return (err, _req, res, _next) => {
    // Erros de banco/provedores podem conter SQL e credenciais. Registre somente códigos permitidos.
    console.error(
      JSON.stringify({ event: 'request.failed', ...safeError(err) }),
    );
    // Agrupa por método e rota em "Erros do sistema"; o caminho é limpo antes de gravar.
    reportError({
      source: 'servidor',
      message: `Falha em ${_req.method} ${String(_req.path || '').replace(/\/\d+(?=\/|$)/g, '/:id')}`,
      stack: JSON.stringify(safeError(err)),
      path: _req.path,
      userId: _req.session?.user?.id,
    });
    if (res.headersSent) return _next(err);
    // Pro usuário: em produção, mensagem genérica. Mostrar a mensagem crua vazava
    // detalhes internos (nome de tabela/coluna num erro de MySQL, path de arquivo,
    // etc.). Em desenvolvimento, mostra tudo pra facilitar o debug local.
    const payload =
      nodeEnv === 'development'
        ? err
        : {
            message:
              'Ocorreu um erro ao processar sua solicitação. Recarregue a página e tente de novo; se persistir, entre em contato com o suporte.',
          };
    if (_req.get('accept')?.includes('application/json')) {
      return res
        .status(500)
        .json({ ok: false, error: payload?.message || 'Erro interno.' });
    }
    sendPage(res.status(500), 'pages/error', { title: 'Erro', error: payload });
  };
}
