// Ritmo das cobranças automáticas: pausa entre mensagens e dias em que a regra roda.
import { env } from '../../core/config/env.ts';

// Intervalo aleatório entre cada envio para reduzir o risco de bloqueio do WhatsApp.
// Usa o min/max da própria regra (em segundos) se definidos; senão cai no padrão de WA_SEND_MIN/MAX_DELAY.
export function delayEntreEnvios(minOverride, maxOverride) {
  const minSec =
    minOverride != null && Number.isFinite(minOverride)
      ? Math.max(0, minOverride)
      : Number.isFinite(env.whatsapp.sendMinDelaySec)
        ? Math.max(0, env.whatsapp.sendMinDelaySec)
        : 3;
  const maxSec =
    maxOverride != null && Number.isFinite(maxOverride)
      ? Math.max(minSec, maxOverride)
      : Number.isFinite(env.whatsapp.sendMaxDelaySec)
        ? Math.max(minSec, env.whatsapp.sendMaxDelaySec)
        : Math.max(minSec, 7);
  const minMs = minSec * 1000;
  const maxMs = maxSec * 1000;
  return minMs + Math.floor(Math.random() * (maxMs - minMs + 1));
}
function valoresDiasSemana(dias) {
  return String(dias ?? '')
    .split(',')
    .filter((item) => item.trim() !== '')
    .map((item) => Number(item.trim()))
    .filter((item) => Number.isInteger(item));
}
export function deveExecutarNoDia(dias, weekdayZeroBase) {
  const valores = valoresDiasSemana(dias);
  if (!valores.length) return true;
  // Formulário novo salva 0..6 (Dom..Sáb). Dados antigos/importados podem vir 1..7 (Seg..Dom).
  const pareceOneBase = valores.every((dia) => dia >= 1 && dia <= 7);
  const weekdayOneBase = weekdayZeroBase === 0 ? 7 : weekdayZeroBase;
  return pareceOneBase
    ? valores.includes(weekdayOneBase)
    : valores.includes(weekdayZeroBase);
}
