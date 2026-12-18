import { supportEmail, supplierIdentity } from './consumerSupport.ts';

export const publicSiteUrl = 'https://ixstreaming.com.br';
export const instagramProfile = 'https://www.instagram.com/ixstreaming/';

export function publicWhatsAppPhone(
  environment: Record<string, string | undefined> = process.env,
) {
  const digits = (environment.IX_STREAMING_WHATSAPP ?? '5531982453768').replace(
    /\D/g,
    '',
  );
  return /^\d{10,15}$/.test(digits) ? digits : '';
}

export function publicOrganizationSchema() {
  const supplier = supplierIdentity();
  const phone = publicWhatsAppPhone();

  return {
    '@type': 'Organization',
    '@id': `${publicSiteUrl}/#organization`,
    name: supplier.name || 'IXTV Streaming',
    alternateName: 'IX TV',
    description: supplier.address
      ? 'Planos mensais de TV online com atendimento pelos canais informados no site.'
      : 'Planos mensais de TV online com atendimento pelos canais digitais informados no site. A empresa não tem endereço comercial para atendimento presencial.',
    url: `${publicSiteUrl}/`,
    logo: `${publicSiteUrl}/assets/images/ixlogo.png`,
    email: supportEmail,
    ...(phone ? { telephone: `+${phone}` } : {}),
    ...(supplier.address
      ? {
          address: {
            '@type': 'PostalAddress',
            streetAddress: supplier.address,
            addressCountry: 'BR',
          },
        }
      : {}),
    sameAs: [instagramProfile],
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer service',
      url: `${publicSiteUrl}/contato`,
      email: supportEmail,
      ...(phone ? { telephone: `+${phone}` } : {}),
      availableLanguage: 'Portuguese',
    },
  };
}
