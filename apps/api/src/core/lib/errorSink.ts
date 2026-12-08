// Ponto único para onde vão os erros do servidor e do navegador. O logger e o
// tratamento de erros chamam reportError; quem grava (no banco) é registrado na
// inicialização com setErrorSink. Sem destino registrado, nada acontece — por
// isso importar este módulo não abre banco.
import { safeError } from '../security/safeError.ts';
import type { ErrorReportInput } from '../../modules/monitoring/errorReportFormat.ts';

type ErrorSink = (report: ErrorReportInput) => Promise<unknown>;
let sink: ErrorSink | undefined;
const pending = new Set<Promise<unknown>>();

export function setErrorSink(next: ErrorSink | undefined) {
  sink = next;
}

export function reportError(report: ErrorReportInput) {
  if (!sink) return;
  // Falhar ao registrar nunca derruba quem relatou. Não usa o logger aqui:
  // um erro do registro voltaria para cá.
  const write = Promise.resolve()
    .then(() => sink?.(report))
    .catch((error) =>
      console.error(JSON.stringify({ event: 'error_report.failed', ...safeError(error) })),
    )
    .finally(() => pending.delete(write));
  pending.add(write);
}

// Para processos curtos (cron): espera as gravações antes de fechar o banco.
export async function flushErrorReports() {
  while (pending.size) await Promise.all(pending);
}
