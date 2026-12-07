import { PublicPage } from '../../features/inicio/PublicPage.tsx';
import {
  DeviceLinks,
  JsonLd,
  breadcrumbSchema,
  deviceContactUrl,
} from '../../features/inicio/DevicePages.tsx';
import { devicePlans } from '../../../../shared/publicDevices.ts';
import { publicPageMetadata } from '../../lib/publicMetadata.ts';

export const metadata = publicPageMetadata({
  title: 'Aparelhos compatíveis com TV online | IX Streaming',
  description:
    'Veja em quais aparelhos a IX Streaming funciona: celular Android, TV Box, Fire TV Stick, Smart TV Samsung, LG e Android TV, iPhone, Roku e Xbox.',
  path: '/aparelhos',
});

export default function DevicesPage() {
  return (
    <PublicPage
      kicker="Aparelhos compatíveis"
      title="Em quais aparelhos dá para assistir?"
      lead={
        <p>
          Escolha seu aparelho para ver o plano indicado, como conferir o
          modelo e o que fazer antes de contratar.
        </p>
      }
    >
      <article className="lp-doc-card">
        <p className="lp-doc-intro">
          A IX Streaming tem dois planos mensais. O plano{' '}
          {devicePlans.android.name}, de R$ {devicePlans.android.price}, atende
          aparelhos com Android e Fire OS. O plano {devicePlans.multi.name}, de
          R$ {devicePlans.multi.price}, também funciona em iPhone, Smart TVs
          Samsung e LG, Roku e Xbox.
        </p>
        <DeviceLinks />
        <p>
          Não achou o seu aparelho ou não sabe qual é o sistema?{' '}
          <a href={deviceContactUrl()}>Fale com o atendimento</a> e envie o
          modelo: a equipe confirma a compatibilidade antes da contratação.
        </p>
      </article>
      <JsonLd
        data={breadcrumbSchema([
          ['Início', '/'],
          ['Aparelhos', '/aparelhos'],
        ])}
      />
    </PublicPage>
  );
}
