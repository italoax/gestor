// Limpa os relatos de erro antes de gravar: corta o tamanho, remove códigos de
// pagamento e outros tokens das URLs e calcula a "impressão digital" que
// agrupa o mesmo erro numa linha só (com contador).
import { createHash } from 'node:crypto';

export type ErrorSource = 'navegador' | 'servidor';

export interface ErrorReportInput {
  source: ErrorSource;
  message?: unknown;
  stack?: unknown;
  path?: unknown;
  userAgent?: unknown;
  userId?: unknown;
}

export interface ErrorReport {
  fingerprint: string;
  source: ErrorSource;
  message: string;
  stack: string | null;
  path: string | null;
  userAgent: string | null;
  userId: number | null;
}

export const ERROR_LIMITS = { message: 500, stack: 4000, path: 300, userAgent: 300 };

// Links de pagamento (/p/..., /pagar/...) e apelidos (/r/...) levam ao cliente:
// o caminho fica, o código não.
const tokenPaths = /\/(p|pagar|r)\/[^/\s?#'"`)]+/g;
// Sequências longas parecidas com tokens, chaves ou hashes.
const longTokens = /\b[A-Za-z0-9_-]{32,}\b/g;
const emails = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const phones = /\+?\d[\d\s().-]{9,}\d/g;

export function redactErrorText(value: string) {
  return value
    .replace(tokenPaths, '/$1/…')
    .replace(longTokens, '…')
    .replace(emails, '[e-mail]')
    .replace(phones, '[telefone]');
}

function clean(value: unknown, max: number) {
  if (value == null) return '';
  // Sem caracteres de controle (exceto quebra de linha) e sem espaços sobrando.
  const text = redactErrorText(
    String(value).replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ').trim(),
  );
  return text.length > max ? text.slice(0, max - 1) + '…' : text;
}

// Só o caminho: query e hash podem levar tokens e filtros com nomes.
export function cleanErrorPath(value: unknown) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  let path = text;
  try {
    path = new URL(text, 'http://gestor.local').pathname;
  } catch {
    path = text.split(/[?#]/)[0];
  }
  return clean(path, ERROR_LIMITS.path);
}

// A primeira linha da pilha que aponta para código (ignora a linha da mensagem).
function firstFrame(stack: string) {
  return (
    stack
      .split('\n')
      .map((line) => line.trim())
      .find((line) => /^at\s|@|\.(?:m?js|tsx?)(?::\d+)?/.test(line))
      // Números de linha mudam a cada build; o arquivo e a função bastam.
      ?.replace(/:\d+(?::\d+)?\)?$/, '')
      .replace(/\?[^)\s]*/, '') ?? ''
  );
}

export function normalizeErrorReport(input: ErrorReportInput): ErrorReport | null {
  const source: ErrorSource = input.source === 'servidor' ? 'servidor' : 'navegador';
  const message = clean(input.message, ERROR_LIMITS.message);
  if (!message) return null;
  const stack = clean(input.stack, ERROR_LIMITS.stack);
  const userId = Number(input.userId);
  const fingerprint = createHash('sha256')
    .update(`${source}\n${message}\n${firstFrame(stack)}`)
    .digest('hex')
    .slice(0, 40);
  return {
    fingerprint,
    source,
    message,
    stack: stack || null,
    path: cleanErrorPath(input.path) || null,
    userAgent: clean(input.userAgent, ERROR_LIMITS.userAgent) || null,
    userId: Number.isSafeInteger(userId) && userId > 0 ? userId : null,
  };
}

// Robôs de busca e ferramentas automáticas (360Spider, Googlebot, Chrome sem
// tela...) quebram de jeitos que gente de verdade não vê: não entram na lista.
const botAgents =
  /bot\b|bot\/|spider|crawl|slurp|headless|lighthouse|facebookexternalhit|python-requests|curl\/|wget/i;

export function isBotUserAgent(userAgent: unknown) {
  return typeof userAgent === 'string' && botAgents.test(userAgent);
}

// O relato do navegador só é aceito quando vem de uma página deste site.
export function isSameOriginReport(
  headers: { secFetchSite?: string; origin?: string },
  appUrl: string,
) {
  if (headers.secFetchSite) return headers.secFetchSite === 'same-origin';
  if (!headers.origin) return false;
  try {
    return new URL(headers.origin).origin === new URL(appUrl).origin;
  } catch {
    return false;
  }
}
