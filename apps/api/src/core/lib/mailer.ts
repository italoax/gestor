// Envio de e-mail pelo SMTP configurado no .env (SMTP_HOST, SMTP_PORT,
// SMTP_USER, SMTP_PASSWORD, SMTP_FROM). Sem configuração, não envia nada.
import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.ts';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

let transporter: Transporter | null = null;

export function mailConfigured() {
  return Boolean(env.smtp.host && env.smtp.from);
}

function transport() {
  transporter ??= nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    // STARTTLS obrigatório na porta 587: a senha nunca vai em texto aberto.
    requireTLS: !env.smtp.secure,
    auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.password } : undefined,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 20_000,
  });
  return transporter;
}

// Devolve false quando o SMTP não está configurado; falhas de envio lançam erro.
export async function sendMail(message: MailMessage) {
  if (!mailConfigured()) return false;
  await transport().sendMail({ from: env.smtp.from, ...message });
  return true;
}
