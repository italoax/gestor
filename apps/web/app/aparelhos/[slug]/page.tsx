import { notFound } from 'next/navigation';
import { PublicPage } from '../../../features/inicio/PublicPage.tsx';
import {
  DeviceLinks,
  DevicePlanCards,
  JsonLd,
  breadcrumbSchema,
  deviceContactUrl,
} from '../../../features/inicio/DevicePages.tsx';
import { findPublicDevice } from '../../../../../shared/publicDevices.ts';
import { publicPageMetadata, publicViewport } from '../../../lib/publicMetadata.ts';

export const viewport = publicViewport;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const device = findPublicDevice((await params).slug);
  if (!device) return {};
  return publicPageMetadata({
    title: device.title,
    description: device.description,
    path: `/aparelhos/${device.slug}`,
  });
}

export default async function DevicePage({ params }: Props) {
  const device = findPublicDevice((await params).slug);
  if (!device) notFound();
  const contact = deviceContactUrl(device);

  return (
    <PublicPage
      kicker="Aparelhos compatíveis"
      title={device.heading}
      lead={
        <p>
          <a href="/aparelhos">Aparelhos</a> / {device.name}
        </p>
      }
    >
      <article className="lp-doc-card">
        <p className="lp-doc-intro">{device.intro}</p>

        <section>
          <h2>Plano indicado</h2>
          <DevicePlanCards device={device} />
          {device.planNote && <p>{device.planNote}</p>}
          <p>
            Cada crédito equivale a 1 tela.
            {device.plans.includes('android') &&
              ' O teste do plano de R$ 25 vale para aparelhos onde ele nunca foi instalado.'}
          </p>
        </section>

        <section>
          <h2>Como conferir o modelo do seu aparelho</h2>
          <p>
            Abra <strong>{device.findModel.path}</strong>.{' '}
            {device.findModel.detail}
          </p>
        </section>

        <section>
          <h2>Antes de contratar</h2>
          <ul>
            {device.tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </section>

        <section>
          <h2>Peça seu teste</h2>
          <p>
            Envie o modelo pelo WhatsApp. O atendimento confirma a
            compatibilidade, libera o teste e orienta a instalação.
          </p>
          <p>
            <a className="lp-btn lp-btn-primary lp-device-cta" href={contact}>
              Confirmar no WhatsApp
            </a>
          </p>
        </section>

        <section>
          <h2>Outros aparelhos</h2>
          <DeviceLinks exclude={device.slug} />
        </section>
      </article>
      <JsonLd
        data={breadcrumbSchema([
          ['Início', '/'],
          ['Aparelhos', '/aparelhos'],
          [device.name, `/aparelhos/${device.slug}`],
        ])}
      />
    </PublicPage>
  );
}
