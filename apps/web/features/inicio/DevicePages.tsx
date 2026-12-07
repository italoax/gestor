import {
  deviceContactMessage,
  devicePlans,
  publicDevices,
  type PublicDevice,
} from '../../../../shared/publicDevices.ts';
import {
  publicSiteUrl,
  publicWhatsAppPhone,
} from '../../../../shared/publicBusiness.ts';

export function deviceContactUrl(device?: PublicDevice) {
  const phone = publicWhatsAppPhone();
  if (!phone) return '/contato';
  const text = device
    ? deviceContactMessage(device)
    : 'Olá! Quero ajuda para escolher o plano para o meu aparelho.';
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export function JsonLd({ data }: { data: object }) {
  return (
    <div
      hidden
      dangerouslySetInnerHTML={{
        __html: `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`,
      }}
    />
  );
}

export function breadcrumbSchema(items: [string, string][]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, path], index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name,
      item: `${publicSiteUrl}${path}`,
    })),
  };
}

// Lista de aparelhos com link para a página de cada um.
export function DeviceLinks({ exclude }: { exclude?: string }) {
  return (
    <ul className="lp-device-links">
      {publicDevices
        .filter((device) => device.slug !== exclude)
        .map((device) => (
          <li key={device.slug}>
            <a href={`/aparelhos/${device.slug}`}>
              <strong>{device.name}</strong>
              <span>
                {device.plans.includes('android')
                  ? `A partir de R$ ${devicePlans.android.price}/mês`
                  : `R$ ${devicePlans.multi.price}/mês`}
              </span>
            </a>
          </li>
        ))}
    </ul>
  );
}

export function DevicePlanCards({ device }: { device: PublicDevice }) {
  return (
    <div className="lp-device-plans">
      {device.plans.map((key) => {
        const plan = devicePlans[key];
        return (
          <div key={key} className="lp-device-plan">
            <strong>{plan.name}</strong>
            <span className="lp-device-price">
              R$ {plan.price}
              <small>/mês</small>
            </span>
            <span>Teste de {plan.trial}</span>
          </div>
        );
      })}
    </div>
  );
}
