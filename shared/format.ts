import { Decimal } from 'decimal.js';
const moneyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});
const saoPauloDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function messagePreview(value: unknown, maxLength = 110) {
  // Slice por unidades UTF-16 pode cortar um emoji e gerar HTML diferente do cliente.
  const characters = Array.from(String(value || '').replace(/\s+/g, ' '));
  return (
    characters.slice(0, maxLength).join('') +
    (characters.length > maxLength ? '…' : '')
  );
}
export function formatMoney(value) {
  const decimal = new Decimal(Number(value ?? 0));
  return moneyFormatter.format(decimal.toNumber()).replace(/R\$\s+/, 'R$');
}
export function formatDateBr(value) {
  if (!value) return '-';
  if (value instanceof Date) {
    return `${pad2(value.getUTCDate())}/${pad2(value.getUTCMonth() + 1)}/${value.getUTCFullYear()}`;
  }
  const text = String(value).trim();
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const br = text.match(/^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/);
  if (br) return `${br[1]}/${br[2]}/${normalizeYear(br[3])}`;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text;
  return `${pad2(date.getUTCDate())}/${pad2(date.getUTCMonth() + 1)}/${date.getUTCFullYear()}`;
}
export function formatDateInput(value) {
  if (!value) return '';
  if (value instanceof Date)
    return `${value.getUTCFullYear()}-${pad2(value.getUTCMonth() + 1)}-${pad2(value.getUTCDate())}`;
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const normalized = normalizeDateInput(text);
  if (normalized) return normalized;
  const date = new Date(text);
  return Number.isNaN(date.getTime())
    ? ''
    : `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}
function pad2(value) {
  return String(value).padStart(2, '0');
}
function normalizeYear(year) {
  return year.length === 2 ? `20${year}` : year;
}
function isValidDateParts(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}
export function normalizeDateInput(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    return isValidDateParts(year, month, day)
      ? `${iso[1]}-${iso[2]}-${iso[3]}`
      : '';
  }
  const br = text.match(/^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/);
  if (!br) return '';
  const yearText = normalizeYear(br[3]);
  const year = Number(yearText);
  const month = Number(br[2]);
  const day = Number(br[1]);
  return isValidDateParts(year, month, day)
    ? `${yearText}-${pad2(month)}-${pad2(day)}`
    : '';
}
function dateOnlyMs(value) {
  if (!value) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return Date.UTC(
      value.getUTCFullYear(),
      value.getUTCMonth(),
      value.getUTCDate(),
    );
  }
  const normalized = normalizeDateInput(value);
  if (normalized) {
    const iso = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso)
      return Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  }
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return null;
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}
// "Hoje" no fuso de São Paulo — server da Hostinger costuma estar em UTC, então
// new Date().getDate() dava o dia ERRADO entre 21h e meia-noite SP (= 00h-03h UTC),
// fazendo um cliente que vence "hoje" aparecer como "vence amanhã".
function todayMsSaoPaulo(now) {
  const parts = saoPauloDateFormatter.formatToParts(now);
  const get = (type) =>
    Number(parts.find((p) => p.type === type)?.value ?? '0');
  return Date.UTC(get('year'), get('month') - 1, get('day'));
}
export function statusByVencimento(status, vencimento, now = new Date(), hour?: unknown) {
  const lower = String(status ?? '').toLowerCase();
  if (lower === 'teste') {
    const end = new Date(`${formatDateInput(vencimento)}T${String(hour || '23:59').slice(0, 5)}:00-03:00`);
    if (Number.isFinite(end.getTime()) && end.getTime() <= now.getTime())
      return { label: 'Teste encerrado', color: 'red', type: 'vencido' };
    return { label: 'Em teste', color: 'green', type: 'nao-vencido' };
  }
  if (lower === 'inativo')
    return { label: 'Inativo', color: 'muted', type: 'inativo' };
  const vencMs = dateOnlyMs(vencimento);
  if (vencMs === null)
    return { label: 'Ativo', color: 'green', type: 'nao-vencido' };
  const todayMs = todayMsSaoPaulo(now);
  const days = Math.round((vencMs - todayMs) / 86400000);
  if (days < 0) return { label: 'Vencido', color: 'red', type: 'vencido' };
  if (days === 0)
    return { label: 'Vence hoje', color: 'yellow', type: 'today' };
  if (days === 1)
    return { label: 'Vence amanhã', color: 'yellow', type: 'pra-vencer' };
  if (days <= 3)
    return {
      label: `${days} dias pra vencer`,
      color: 'yellow',
      type: 'pra-vencer',
    };
  return { label: 'Ativo', color: 'green', type: 'nao-vencido' };
}
// Chave numérica de urgência para ORDENAR a coluna Status (não é exibida).
// Quanto MAIOR o número, mais urgente: vencidos ficam positivos e crescem com os
// dias de atraso; "vence amanhã" > "3 dias pra vencer"; ativos ficam negativos.
// Inativo e sem-data ficam no fundo (menos urgentes). Assim, ordem crescente vai
// do menos urgente (Ativo/Inativo) ao mais urgente (mais vencido), e decrescente
// mostra os mais vencidos no topo — além de ordenar por data dentro de cada status.
export function statusUrgency(status, vencimento, now = new Date()) {
  const lower = String(status ?? '').toLowerCase();
  if (lower === 'inativo') return -1000000;
  const vencMs = dateOnlyMs(vencimento);
  if (vencMs === null) return -100000; // Ativo sem data conhecida
  const todayMs = todayMsSaoPaulo(now);
  const days = Math.round((vencMs - todayMs) / 86400000);
  return -days; // days < 0 (vencido) => valor positivo alto => mais urgente
}
export function badgeStatusByVencimento(status, vencimento) {
  const current = statusByVencimento(status, vencimento);
  return `<span class="badge badge-${current.color}">${current.label}</span>`;
}
export function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}
export function toNullableString(value) {
  const text = String(value ?? '').trim();
  return text === '' ? null : text;
}
export function boolField(value) {
  return value === '1' || value === 'on' || value === 'true' || value === true
    ? 1
    : 0;
}
