export const supportEmail = 'suporte@ixstreaming.com.br';

export function supportEmailUrl(subject: string) {
  return `mailto:${supportEmail}?subject=${encodeURIComponent(subject)}`;
}

// Somente informações públicas, preenchidas pelo responsável pelo negócio.
export function supplierIdentity(
  environment: Record<string, string | undefined> = process.env,
) {
  return {
    name: (environment.IX_STREAMING_LEGAL_NAME || '').trim().slice(0, 200),
    cnpj: (environment.IX_STREAMING_CNPJ || '').trim().slice(0, 32),
    address: (environment.IX_STREAMING_BUSINESS_ADDRESS || '')
      .trim()
      .slice(0, 400),
    email: supportEmail,
  };
}
