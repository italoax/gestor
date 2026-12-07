import { PlanFinder } from './PlanFinder.tsx';
import { SiteFooter } from './SiteFooter.tsx';
import { TermsAcceptance } from './TermsAcceptance.tsx';
import { ConsumerSupport } from './ConsumerSupport.tsx';
import { SiteBrand } from './SiteBrand.tsx';

const whatsappPath =
  'M13.601 2.326A7.85 7.85 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.9 7.9 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93A7.9 7.9 0 0 0 13.6 2.326zM7.994 14.521a6.6 6.6 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.56 6.56 0 0 1 4.66 1.931 6.56 6.56 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592m3.615-4.934c-.197-.099-1.17-.578-1.353-.646-.182-.065-.315-.099-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.103-1.372-.114-.198-.011-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.099-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34-.114-.007-.247-.007-.38-.007a.73.73 0 0 0-.529.247c-.182.198-.691.677-.691 1.654s.71 1.916.81 2.049c.098.133 1.394 2.132 3.383 2.992.47.205.84.326 1.129.418.475.152.904.129 1.246.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.182-.133-.38-.232';

// Traços simples (24×24) para os ícones da página.
const icons = {
  play: 'M8 5.5v13l10-6.5-10-6.5Z',
  chat: 'M21 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-5.2A8.5 8.5 0 1 1 21 12Z',
  key: 'M14.5 9.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM13.3 12.3 20 19M17 16l2-2',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  down: 'm6 9 6 6 6-6',
};

function Icon({ d, className = 'lp-icon' }: { d: string; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

function WhatsAppIcon() {
  return (
    <svg
      className="lp-icon"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d={whatsappPath} />
    </svg>
  );
}

// Título no estilo da página: primeira parte escura, final na cor da marca.
function Title({
  id,
  lead,
  accent,
  light = false,
  start = false,
}: {
  id?: string;
  lead: string;
  accent: string;
  light?: boolean;
  start?: boolean;
}) {
  return (
    <h2
      id={id}
      className={`lp-title${light ? ' lp-title-light' : ''}${start ? ' lp-title-start' : ''}`}
    >
      {lead} <em>{accent}</em>
    </h2>
  );
}

const steps = [
  {
    icon: icons.play,
    title: 'Escolha',
    text: 'Veja as opções de R$ 25 e R$ 30 por mês e escolha qual você quer conhecer melhor.',
  },
  {
    icon: icons.chat,
    title: 'Tire dúvidas',
    text: 'Consulte a programação, os aparelhos compatíveis e as condições do plano antes de contratar.',
  },
  {
    icon: icons.key,
    title: 'Ative',
    text: 'Fale com o atendimento sobre o pagamento e receba as orientações para começar a assistir.',
  },
];

const deviceList = [
  'Celulares e tablets Android',
  'TV Box, Mi TV Stick e Mi Box',
  'Smart TVs com Android TV',
  'Smart TVs Samsung e LG',
  'Fire TV',
  'Roku TV',
  'iPhone (iOS)',
  'Xbox',
];

const plans = [
  {
    key: '25',
    label: 'Plano Android',
    name: 'Android',
    description: 'Para quem assiste em aparelhos com Android.',
    price: '25',
    features: [
      'Teste de 3 dias, se nunca foi instalado no aparelho',
      '1 crédito = 1 tela',
      'Celulares, tablets, TV Box, Mi TV Stick e Mi Box',
      'Smart TVs com sistema Android TV',
      'Fire TV com Fire OS compatível com o aplicativo',
    ],
  },
  {
    key: '30',
    label: 'Plano Multidispositivos',
    name: 'Multidispositivos',
    description: 'Para quem quer assistir em aparelhos diferentes.',
    price: '30',
    features: [
      'Teste de 4 horas',
      '1 crédito = 1 tela',
      'Android, Android TV e iPhone (iOS)',
      'Smart TVs Samsung e LG, Roku TV e Xbox',
      'Fire TV com Vega OS (Stick 4K Select 2025 e Stick HD 2026)',
    ],
  },
];

// Compatibilidade por plano: true = compatível, false = não, null = consulte.
// Cada linha leva à página do aparelho em /aparelhos/<slug>.
const devices: [string, boolean | null, boolean | null, string][] = [
  ['Celular e tablet Android', true, true, 'celular-android'],
  ['TV Box Android, Mi TV Stick e Mi Box', true, true, 'tv-box'],
  [
    'Smart TV com Android TV (TCL, Philips, Sony, AOC, Philco, Toshiba)',
    true,
    true,
    'smart-tv-android',
  ],
  ['Fire TV com Fire OS', true, null, 'fire-tv'],
  ['Fire TV com Vega OS', false, true, 'fire-tv'],
  ['iPhone (iOS)', false, true, 'iphone'],
  ['Smart TV Samsung', false, true, 'smart-tv-samsung'],
  ['Smart TV LG', false, true, 'smart-tv-lg'],
  ['Roku TV', false, true, 'roku'],
  ['Xbox', false, true, 'xbox'],
];

const faqs = [
  [
    'Posso testar antes de contratar?',
    'No plano de R$ 25, o teste é de 3 dias, desde que nunca tenha sido instalado no aparelho. No plano de R$ 30, o teste é de 4 horas. Solicite seu teste pelo WhatsApp.',
  ],
  [
    'Quantas telas posso usar por crédito?',
    'Cada crédito equivale a 1 tela. Para mais telas, consulte o atendimento sobre os créditos necessários.',
  ],
  [
    'Quanto custam os planos?',
    'O plano ixstreaming Android custa R$ 25,00 por mês. O plano ixstreaming Multidispositivos custa R$ 30,00 por mês.',
  ],
  [
    'Qual é a diferença entre os planos?',
    'O plano de R$ 25 oferece compatibilidade com aparelhos Android e Android TV: Mi TV Stick, Xiaomi TV Stick, Mi Box, TV Box Android, celulares e tablets. Também atende modelos Fire TV e Fire TV Stick compatíveis com o aplicativo. Em TVs TCL, Philips, Sony, AOC, Philco e Toshiba, é necessário que o modelo tenha sistema Android TV. O diferencial do plano de R$ 30 é a compatibilidade com diferentes aparelhos, conforme o modelo, incluindo iPhone (iOS), Xbox, TVs Samsung, LG e Roku. Confirme seu modelo com o atendimento.',
  ],
  [
    'Em quais aparelhos posso assistir?',
    'Para aparelhos Android, você pode escolher qualquer um dos planos. O plano de R$ 30 também atende Fire TV Stick 4K Select (2025) e Fire TV Stick HD (2026), com Vega OS, que não funcionam no plano de R$ 25. Além deles, atende iPhone, Xbox e Smart TVs de marcas como Samsung, LG, TCL, Philips, Sony, AOC, Philco e Toshiba, além de Roku TV, Android TV e Google TV. A compatibilidade depende do modelo, do sistema e do aplicativo disponível. Informe o modelo do seu aparelho ao atendimento para confirmar e receber as orientações de configuração.',
  ],
  [
    'Como faço para contratar?',
    'Escolha um plano nesta página e entre em contato. Você poderá tirar suas dúvidas e combinar o pagamento e a ativação.',
  ],
  [
    'Posso consultar os canais antes?',
    'Sim, peça ao atendimento informações sobre a programação disponível no plano que você está considerando.',
  ],
];

function Support({ value }: { value: boolean | null }) {
  if (value === null)
    return <span className="lp-support lp-support-ask">Consulte</span>;
  return value ? (
    <span className="lp-support lp-support-yes">
      <Icon d={icons.check} />
      <span className="lp-sr-only">Compatível</span>
    </span>
  ) : (
    <span className="lp-support lp-support-no">
      <span aria-hidden="true">—</span>
      <span className="lp-sr-only">Não compatível</span>
    </span>
  );
}

export function LandingContent({ data }: { data?: any }) {
  const contact = data.contacts['none'];
  return (
    <div className="lp" data-react-page="inicio">
      <a className="skip-link" href="#conteudo">
        Pular para o conteúdo
      </a>

      <main id="conteudo">
        <section className="lp-hero">
          <header className="wrap lp-header">
            <SiteBrand />
            <nav className="lp-nav" aria-label="Menu principal">
              <a href="#como-funciona">Como funciona</a>
              <a href="#planos">Planos</a>
              <a href="#aparelhos">Aparelhos</a>
              <a href="#duvidas">Dúvidas</a>
            </nav>
          </header>
          <div className="wrap lp-hero-grid">
            <div className="lp-hero-copy">
              <h1>
                Assista TV online <em>no aparelho que você já tem</em>
              </h1>
              <p className="lp-hero-lead">
                Conheça a IX Streaming: planos de IPTV e TV online a partir de
                R$&nbsp;25 por mês, com atendimento pelo WhatsApp para confirmar
                seu aparelho.
              </p>
              <div className="lp-actions">
                <a className="lp-btn lp-btn-accent" href="#planos">
                  Quero conhecer os planos
                </a>
                <a className="lp-btn lp-btn-outline-light" href={contact}>
                  <WhatsAppIcon />
                  Falar no WhatsApp
                </a>
              </div>
            </div>
            <div className="lp-hero-art" aria-hidden="true">
              <div className="lp-screen">
                <span className="lp-screen-play">
                  <Icon d={icons.play} />
                </span>
              </div>
              <span className="lp-screen-stand" />
              <span className="lp-chip lp-chip-a">A partir de R$ 25/mês</span>
              <span className="lp-chip lp-chip-b">Teste antes de assinar</span>
            </div>
          </div>
          <a
            className="lp-scroll"
            href="#como-funciona"
            aria-label="Ver como funciona"
          >
            <Icon d={icons.down} />
          </a>
        </section>

        <section className="lp-section">
          <div className="wrap lp-narrow">
            <Title
              lead="Planos mensais de TV online"
              accent="para o seu momento de entretenimento"
            />
            <p className="lp-text">
              A IX Streaming oferece planos mensais de canais de TV. Conheça as
              opções, confira se o seu aparelho é compatível e combine tudo com
              o nosso atendimento antes de contratar.
            </p>
            <p className="lp-text">
              Quer saber mais? Fale com a gente e tire todas as suas dúvidas.
            </p>
            <a className="lp-btn lp-btn-primary" href={contact}>
              <WhatsAppIcon />
              Quero tirar minhas dúvidas
            </a>
          </div>
        </section>

        <section className="lp-band" id="como-funciona">
          <div className="wrap">
            <Title
              lead="Como funciona,"
              accent="do contato ao primeiro play"
              light
            />
            <div className="lp-steps">
              {steps.map((step, index) => (
                <article key={step.title} className="lp-step">
                  <span className="lp-step-icon">
                    <Icon d={step.icon} />
                  </span>
                  <span className="lp-step-number">Passo {index + 1}</span>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </article>
              ))}
            </div>
            <a className="lp-btn lp-btn-accent" href="#planos">
              Quero ver os planos
            </a>
          </div>
        </section>

        <section className="lp-section" id="planos">
          <div className="wrap">
            <Title lead="Escolha" accent="o seu plano" />
            <p className="lp-text lp-text-center">
              Escolha pelo aparelho onde você vai assistir. Mensalidades simples
              de entender.
            </p>
            <div className="lp-finder">
              <PlanFinder
                contacts={data.contacts}
                contactReady={data.contactReady}
              />
            </div>
            <div className="lp-plans">
              {plans.map((plan) => (
                <article key={plan.key} className="lp-plan">
                  <div className="lp-plan-top">
                    <span>{plan.label}</span>
                    <p className="lp-plan-price">
                      <small>R$</small>
                      <strong>{plan.price}</strong>
                      <small>,00/mês</small>
                    </p>
                    <p>{plan.description}</p>
                  </div>
                  <ul>
                    {plan.features.map((feature) => (
                      <li key={feature}>
                        <Icon d={icons.check} />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <a
                    className="lp-btn lp-btn-primary"
                    href={data.contacts[plan.key]}
                  >
                    <WhatsAppIcon />
                    Quero este plano
                  </a>
                </article>
              ))}
            </div>
            <aside
              className="lp-warning"
              aria-label="Atenção à compatibilidade do Fire TV"
            >
              <strong>
                Atenção ao plano de R$ 25: Fire TV com Vega OS não é compatível
              </strong>
              <p>
                O plano de R$ 25 não funciona no{' '}
                <b>Fire TV Stick 4K Select (2025)</b> nem no{' '}
                <b>Fire TV Stick HD (2026)</b>, que usam Vega OS.{' '}
                <b>Esses dois modelos são compatíveis com o plano de R$ 30.</b>{' '}
                Para outros modelos com Vega OS, escolha o plano de R$ 30 e
                confirme o aparelho com o atendimento.
              </p>
            </aside>
          </div>
        </section>

        <section className="lp-dark">
          <div className="wrap lp-dark-grid">
            <div>
              <Title
                lead="Seja qual for o seu aparelho,"
                accent="tem um plano para você"
                light
                start
              />
              <p>
                Confira onde cada plano funciona. A compatibilidade depende do
                modelo, do sistema e do aplicativo.
              </p>
              <a className="lp-btn lp-btn-accent" href="#aparelhos">
                Ver compatibilidade
              </a>
            </div>
            <ul className="lp-checklist">
              {deviceList.map((item) => (
                <li key={item}>
                  <Icon d={icons.check} />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="lp-statement">
          <p className="wrap">
            Teste antes de assinar, 1 crédito por tela e atendimento pelo
            WhatsApp para confirmar o seu aparelho.
          </p>
        </section>

        <section className="lp-section" id="aparelhos">
          <div className="wrap">
            <Title lead="Onde cada" accent="plano funciona" />
            <p className="lp-text lp-text-center">
              Toque no aparelho para ver o plano indicado e como conferir o
              modelo. Na dúvida, informe o modelo ao atendimento.
            </p>
            <div className="lp-table-card">
              <table className="lp-table">
                <thead>
                  <tr>
                    <th scope="col">Aparelho</th>
                    <th scope="col">
                      R$ 25/mês
                      <small>Android</small>
                    </th>
                    <th scope="col">
                      R$ 30/mês
                      <small>Multi&shy;dispositivos</small>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {devices.map(([name, android, multi, slug]) => (
                    <tr key={name}>
                      <th scope="row">
                        <a href={`/aparelhos/${slug}`}>{name}</a>
                      </th>
                      <td>
                        <Support value={android} />
                      </td>
                      <td>
                        <Support value={multi} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="lp-section lp-section-gray" id="duvidas">
          <div className="wrap lp-faq">
            <div>
              <Title id="faq-title" lead="Dúvidas" accent="frequentes" start />
              <p className="lp-text">
                Não encontrou sua resposta? Conte qual é o seu aparelho e a
                gente ajuda você a escolher o plano.
              </p>
              <a className="lp-btn lp-btn-primary" href={contact}>
                <WhatsAppIcon />
                Falar com o atendimento
              </a>
            </div>
            <div className="lp-faq-list" aria-labelledby="faq-title">
              {faqs.map(([question, answer], index) => (
                <details key={question} name="faq" open={index === 0}>
                  <summary>{question}</summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-section" id="contato">
          <div className="wrap lp-narrow">
            <Title lead="Pronto para" accent="começar?" />
            <p className="lp-text">
              Escolha seu plano, tire suas dúvidas e combine a ativação com o
              nosso atendimento.
            </p>
            {data.contactReady ? (
              <a className="lp-btn lp-btn-primary lp-btn-wide" href={contact}>
                <WhatsAppIcon />
                Conversar no WhatsApp
              </a>
            ) : (
              <p className="lp-cta-pending">
                Nosso contato para novas assinaturas estará disponível em breve.
              </p>
            )}
            <a
              className="lp-social"
              href="https://www.instagram.com/ixstreaming/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram @ixstreaming, abre em nova aba"
            >
              Siga no Instagram · @ixstreaming
            </a>
          </div>
        </section>
        <ConsumerSupport contactUrl={contact} />
      </main>
      <div className="lp-footer">
        <SiteFooter year={data.year} acceptanceControl />
      </div>
      <TermsAcceptance />

      <a
        className="whatsapp-float"
        href={contact}
        aria-label="Falar com a gente pelo WhatsApp"
        title="Falar pelo WhatsApp"
      >
        <WhatsAppIcon />
      </a>
    </div>
  );
}
