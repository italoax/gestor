// Limpeza diária de registros que só servem por um tempo. Cada regra apaga em
// lotes de 1000 para não travar o banco. Dados de clientes, transações,
// pagamentos e aceites de termos nunca entram aqui.
import { execute as defaultExecute } from '../../core/db/mysql.ts';

export const REGRAS_RETENCAO = [
  {
    nome: 'eventos de segurança com mais de 180 dias',
    sql: 'DELETE FROM security_events WHERE created_at < UTC_TIMESTAMP() - INTERVAL 180 DAY ORDER BY id LIMIT 1000',
  },
  {
    nome: 'notificações lidas com mais de 90 dias',
    sql: 'DELETE FROM notificacoes WHERE lida = 1 AND created_at < UTC_TIMESTAMP() - INTERVAL 90 DAY ORDER BY id LIMIT 1000',
  },
  {
    nome: 'notificações com mais de 1 ano',
    sql: 'DELETE FROM notificacoes WHERE created_at < UTC_TIMESTAMP() - INTERVAL 365 DAY ORDER BY id LIMIT 1000',
  },
  {
    nome: 'alertas de automação resolvidos há mais de 90 dias',
    sql: 'DELETE FROM automation_incidents WHERE resolved_at IS NOT NULL AND resolved_at < UTC_TIMESTAMP() - INTERVAL 90 DAY ORDER BY id LIMIT 1000',
  },
  {
    nome: 'links de troca de senha vencidos há mais de 7 dias',
    sql: 'DELETE FROM password_resets WHERE expires_at < UTC_TIMESTAMP() - INTERVAL 7 DAY ORDER BY id LIMIT 1000',
  },
  {
    nome: 'respostas automáticas com mais de 90 dias',
    sql: 'DELETE FROM whatsapp_auto_replies WHERE created_at < UTC_TIMESTAMP() - INTERVAL 90 DAY ORDER BY id LIMIT 1000',
  },
];

// Tabela ainda não criada (recurso nunca usado nesta instalação) não é erro.
const TABELA_AUSENTE = 'ER_NO_SUCH_TABLE';

export function createDataRetention({
  execute = defaultExecute,
  regras = REGRAS_RETENCAO,
  onError = (_error: unknown) => {},
  onCleanup = (_nome: string, _apagados: number) => {},
  intervalMs = 24 * 60 * 60 * 1000,
}: Record<string, any> = {}) {
  let timer: ReturnType<typeof setInterval> | undefined;
  let pending: Promise<void> | undefined;
  let stopping = false;

  async function limpar() {
    for (const regra of regras) {
      let apagados = 0;
      try {
        while (!stopping) {
          const result = await execute(regra.sql);
          apagados += Number(result?.affectedRows || 0);
          if (Number(result?.affectedRows || 0) < 1000) break;
        }
      } catch (error) {
        if ((error as any)?.code !== TABELA_AUSENTE) onError(error);
      }
      if (apagados) onCleanup(regra.nome, apagados);
    }
  }

  function check() {
    if (stopping) return Promise.resolve();
    pending ??= limpar().finally(() => {
      pending = undefined;
    });
    return pending;
  }

  return {
    check,
    start() {
      if (stopping || timer) return;
      timer = setInterval(() => void check(), intervalMs);
      timer.unref?.();
      void check();
    },
    async stop() {
      stopping = true;
      clearInterval(timer);
      timer = undefined;
      await pending;
    },
  };
}
