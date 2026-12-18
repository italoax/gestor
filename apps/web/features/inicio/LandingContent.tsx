import { PlanFinder } from './PlanFinder.tsx';
import { SiteFooter } from './SiteFooter.tsx';
import { TermsAcceptance } from './TermsAcceptance.tsx';
import { ConsumerSupport } from './ConsumerSupport.tsx';
import { LandingTopbar } from './LandingTopbar.tsx';
import { publicAssetUrl } from '../../lib/publicAssets.ts';
import { publicSiteFacts } from '../../../../shared/publicSiteFacts.ts';

const whatsappPath =
  'M13.601 2.326A7.85 7.85 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.9 7.9 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93A7.9 7.9 0 0 0 13.6 2.326zM7.994 14.521a6.6 6.6 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.56 6.56 0 0 1 4.66 1.931 6.56 6.56 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592m3.615-4.934c-.197-.099-1.17-.578-1.353-.646-.182-.065-.315-.099-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.103-1.372-.114-.198-.011-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.099-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34-.114-.007-.247-.007-.38-.007a.73.73 0 0 0-.529.247c-.182.198-.691.677-.691 1.654s.71 1.916.81 2.049c.098.133 1.394 2.132 3.383 2.992.47.205.84.326 1.129.418.475.152.904.129 1.246.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.182-.133-.38-.232';

// Traços simples (24×24) para os ícones da página.
const icons = {
  play: 'M8 5.5v13l10-6.5-10-6.5Z',
  chat: 'M21 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-5.2A8.5 8.5 0 1 1 21 12Z',
  key: 'M14.5 9.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM13.3 12.3 20 19M17 16l2-2',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  down: 'm6 9 6 6 6-6',
  right: 'm9 6 6 6-6 6',
  tv: 'M3.5 5.5h17v11h-17zM8 20h8M12 16.5V20',
  shield: 'M12 3 5 6v5.5c0 4.2 2.9 7.8 7 9 4.1-1.2 7-4.8 7-9V6l-7-3ZM9 12l2 2 4-4',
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

// Cabeçalho de seção: rótulo curto acima e título com o final em destaque.
function SectionHeading({
  id,
  kicker,
  lead,
  accent,
  light = false,
  start = false,
}: {
  id?: string;
  kicker: string;
  lead: string;
  accent: string;
  light?: boolean;
  start?: boolean;
}) {
  return (
    <div
      className={`lp-heading${light ? ' lp-heading-light' : ''}${start ? ' lp-heading-start' : ''}`}
    >
      <p className="lp-kicker">{kicker}</p>
      <h2 id={id} className="lp-title">
        {lead} <em>{accent}</em>
      </h2>
    </div>
  );
}

const heroPoints = [
  'Teste antes de assinar',
  '1 crédito = 1 tela',
  'Atendimento pelo WhatsApp',
];

const benefits = [
  {
    icon: icons.play,
    title: 'Teste antes de assinar',
    text: '3 dias no plano de R$ 25 e 4 horas no plano de R$ 30. Você confere o serviço no seu aparelho antes de contratar.',
  },
  {
    icon: icons.tv,
    title: 'Aparelho confirmado',
    text: 'Informe o modelo e confirmamos qual plano funciona nele. Você só contrata depois de saber que é compatível.',
  },
  {
    icon: icons.chat,
    title: 'Atendimento direto',
    text: 'Planos, programação, pagamento e instalação: tire suas dúvidas com a nossa equipe pelo WhatsApp.',
  },
  {
    icon: icons.shield,
    title: '7 dias para desistir',
    text: 'Contratações à distância podem ser canceladas em até 7 dias, com reembolso, como prevê o Código de Defesa do Consumidor.',
  },
];

const steps = [
  {
    icon: icons.play,
    title: 'Escolha o plano',
    text: 'Compare os planos de R$ 25 e R$ 30 e veja qual atende o aparelho em que você vai assistir.',
  },
  {
    icon: icons.chat,
    title: 'Confirme o aparelho',
    text: 'Envie o modelo pelo WhatsApp. Confirmamos a compatibilidade e respondemos suas dúvidas sobre a programação.',
  },
  {
    icon: icons.key,
    title: 'Ative e assista',
    text: 'Combine o pagamento com o atendimento e receba as orientações para instalar e começar a assistir.',
  },
];

const plans = [
  {
    key: '25',
    name: 'Plano Android',
    description: 'Para aparelhos com Android, Android TV e Fire OS.',
    price: '25',
    badge: '',
    features: [
      'Teste de 3 dias, se nunca foi instalado no aparelho',
      '1 crédito = 1 tela',
      'Celulares, tablets e TV Box Android',
      'Mi TV Stick, Mi Box e Smart TVs com Android TV',
      'Fire TV com Fire OS',
    ],
  },
  {
    key: '30',
    name: 'Plano iPhone e Smart TV',
    description: 'Para aparelhos que não usam Android.',
    price: '30',
    badge: '',
    features: [
      'Teste de 4 horas',
      '1 crédito = 1 tela',
      'iPhone (iOS)',
      'Smart TVs Samsung e LG, Roku TV e Xbox',
      'Fire TV com Vega OS (Stick 4K Select 2025 e Stick HD 2026)',
    ],
  },
];

// Cada aparelho usa um único plano (25 = Android, 30 = iPhone e Smart TV).
// Cada linha leva à página do aparelho em /aparelhos/<slug>.
const devices: [string, '25' | '30', string][] = [
  ['Celular e tablet Android', '25', 'celular-android'],
  ['TV Box Android, Mi TV Stick e Mi Box', '25', 'tv-box'],
  [
    'Smart TV com Android TV (TCL, Philips, Sony, AOC, Philco, Toshiba)',
    '25',
    'smart-tv-android',
  ],
  ['Fire TV com Fire OS', '25', 'fire-tv'],
  ['Fire TV com Vega OS', '30', 'fire-tv'],
  ['iPhone (iOS)', '30', 'iphone'],
  ['Smart TV Samsung', '30', 'smart-tv-samsung'],
  ['Smart TV LG', '30', 'smart-tv-lg'],
  ['Roku TV', '30', 'roku'],
  ['Xbox', '30', 'xbox'],
];
const planLabels = { '25': 'Android', '30': 'iPhone e Smart TV' };

// As perguntas também publicadas para o Google (JSON-LD da página) vêm de
// publicSiteFacts, para o texto visível e o estruturado nunca divergirem.
const [testFaq, screensFaq, pricesFaq, hireFaq] = publicSiteFacts.faqs.map(
  ({ question, answer }) => [question, answer] as const,
);
const faqs = [
  testFaq,
  pricesFaq,
  [
    'Qual é a diferença entre os planos?',
    'A diferença está nos aparelhos compatíveis. O plano de R$ 25 atende aparelhos Android e Android TV (celulares, tablets, TV Box, Mi TV Stick e Mi Box) e Fire TV com Fire OS. Em TVs TCL, Philips, Sony, AOC, Philco e Toshiba, o modelo precisa ter Android TV. O plano de R$ 30 é para aparelhos que não usam Android: iPhone (iOS), Fire TV com Vega OS, Xbox, Smart TVs Samsung e LG e Roku TV.',
  ],
  [
    'Como sei se o meu aparelho é compatível?',
    'Confira a tabela de compatibilidade nesta página ou toque no aparelho para ver como identificar o modelo. A compatibilidade depende do modelo, do sistema e do aplicativo disponível; na dúvida, informe o modelo ao atendimento antes de contratar.',
  ],
  screensFaq,
  hireFaq,
  [
    'Posso consultar a programação antes?',
    'Sim. Peça ao atendimento a programação disponível no plano que você está considerando.',
  ],
  [
    'Como faço para cancelar?',
    'Pelo mesmo WhatsApp da contratação ou pelo e-mail de atendimento informado no fim da página. Em contratações à distância, você pode desistir em até 7 dias e pedir o reembolso (art. 49 do Código de Defesa do Consumidor).',
  ],
];

export function LandingContent({ data }: { data?: any }) {
  const contact = data.contacts['none'];
  return (
    <div className="lp" data-react-page="inicio">
      <a className="skip-link" href="#conteudo">
        Pular para o conteúdo
      </a>

      <LandingTopbar />

      <main id="conteudo">
        <section className="lp-hero">
          <div className="wrap lp-hero-grid">
            <div className="lp-hero-copy">
              <h1>
                Assista TV online <em>no aparelho que você já tem</em>
              </h1>
              <p className="lp-hero-lead">
                Planos mensais a partir de R$&nbsp;25, com teste antes de
                assinar e atendimento pelo WhatsApp para confirmar a
                compatibilidade do seu aparelho.
              </p>
              <div className="lp-actions">
                <a className="lp-btn lp-btn-accent" href="#planos">
                  Ver planos e preços
                </a>
                <a className="lp-btn lp-btn-outline-light" href={contact}>
                  <WhatsAppIcon />
                  Falar no WhatsApp
                </a>
              </div>
              <ul className="lp-hero-points">
                {heroPoints.map((point) => (
                  <li key={point}>
                    <Icon d={icons.check} />
                    {point}
                  </li>
                ))}
              </ul>
            </div>
            <div className="lp-hero-art" aria-hidden="true">
              <div className="lp-screen">
                <img
                  className="lp-screen-logo"
                  src={publicAssetUrl('/assets/images/ixlogo.svg')}
                  alt=""
                  width="828"
                  height="350"
                />
                <span className="lp-screen-bar">
                  <span />
                </span>
              </div>
              <span className="lp-screen-stand" />
              <span className="lp-chip lp-chip-a">A partir de R$ 25/mês</span>
              <span className="lp-chip lp-chip-b">Teste antes de assinar</span>
            </div>
          </div>
          <a
            className="lp-scroll"
            href="#vantagens"
            aria-label="Ver as vantagens"
          >
            <Icon d={icons.down} />
          </a>
        </section>

        <section className="lp-section" id="vantagens">
          <div className="wrap">
            <SectionHeading
              kicker="Por que a IXTV Streaming"
              lead="Tudo esclarecido"
              accent="antes de você contratar"
            />
            <div className="lp-benefits">
              {benefits.map((benefit) => (
                <article key={benefit.title} className="lp-benefit">
                  <span className="lp-benefit-icon">
                    <Icon d={benefit.icon} />
                  </span>
                  <h3>{benefit.title}</h3>
                  <p>{benefit.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-band" id="como-funciona">
          <div className="wrap">
            <SectionHeading
              kicker="Como funciona"
              lead="Do primeiro contato"
              accent="ao primeiro play"
              light
            />
            <ol className="lp-steps">
              {steps.map((step, index) => (
                <li key={step.title} className="lp-step">
                  <span className="lp-step-icon">
                    <Icon d={step.icon} />
                  </span>
                  <span className="lp-step-number">Passo {index + 1}</span>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </li>
              ))}
            </ol>
            <a className="lp-btn lp-btn-accent" href="#planos">
              Ver planos e preços
            </a>
          </div>
        </section>

        <section className="lp-section" id="planos">
          <div className="wrap">
            <SectionHeading
              kicker="Planos e preços"
              lead="Planos mensais"
              accent="a partir de R$ 25"
            />
            <p className="lp-text lp-text-center">
              A diferença entre os planos está nos aparelhos compatíveis.
              Escolha pelo aparelho em que você vai assistir.
            </p>
            <div className="lp-plans">
              {plans.map((plan) => (
                <article
                  key={plan.key}
                  className="lp-plan"
                  aria-labelledby={`plano-${plan.key}`}
                >
                  <div className="lp-plan-top">
                    <div className="lp-plan-name">
                      <h3 id={`plano-${plan.key}`}>{plan.name}</h3>
                      {plan.badge && (
                        <span className="lp-plan-badge">{plan.badge}</span>
                      )}
                    </div>
                    <p className="lp-plan-price">
                      <span className="lp-plan-currency">R$</span>
                      <strong>{plan.price}</strong>
                      <span className="lp-plan-cents">,00</span>
                      <span className="lp-plan-period">/mês</span>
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
                    Contratar pelo WhatsApp
                  </a>
                </article>
              ))}
            </div>
            <aside className="lp-warning" aria-labelledby="aviso-vega">
              <strong id="aviso-vega">
                Fire TV com Vega OS: escolha o plano de R$ 30
              </strong>
              <p>
                Fire TV com <b>Fire OS</b> funciona no plano de R$ 25. Já o{' '}
                <b>Fire TV Stick 4K Select (2025)</b> e o{' '}
                <b>Fire TV Stick HD (2026)</b> usam <b>Vega OS</b> e não
                funcionam no plano de R$ 25: para eles, escolha o plano de
                R$ 30. Na dúvida sobre o sistema, confirme o modelo com o
                atendimento.
              </p>
            </aside>
            <div className="lp-finder">
              <PlanFinder
                contacts={data.contacts}
                contactReady={data.contactReady}
              />
            </div>
          </div>
        </section>

        <section className="lp-section lp-section-gray" id="aparelhos">
          <div className="wrap">
            <SectionHeading
              kicker="Compatibilidade"
              lead="Onde cada"
              accent="plano funciona"
            />
            <p className="lp-text lp-text-center">
              Toque no aparelho para ver o plano indicado e como identificar o
              modelo. Na dúvida, informe o modelo ao atendimento.
            </p>
            <div className="lp-table-card">
              <table className="lp-table">
                <caption className="lp-sr-only">
                  Plano indicado para cada aparelho
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Aparelho</th>
                    <th scope="col">Plano indicado</th>
                  </tr>
                </thead>
                <tbody>
                  {devices.map(([name, plan, slug]) => (
                    <tr key={name}>
                      <th scope="row">
                        <a href={`/aparelhos/${slug}`}>{name}</a>
                      </th>
                      <td>
                        <span className="lp-table-plan">
                          <span className={`lp-plan-pill lp-plan-pill-${plan}`}>
                            <strong>R$ {plan}</strong>
                            <span>{planLabels[plan]}</span>
                          </span>
                          <Icon d={icons.right} className="lp-icon lp-table-go" />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="lp-section" id="duvidas">
          <div className="wrap lp-faq">
            <div className="lp-faq-intro">
              <SectionHeading
                id="faq-title"
                kicker="Dúvidas"
                lead="Perguntas"
                accent="frequentes"
                start
              />
              <p className="lp-text">
                Não encontrou a resposta? Fale com o atendimento e informe o
                modelo do seu aparelho.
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

        <section className="lp-cta" id="contato">
          <div className="wrap lp-cta-inner">
            <SectionHeading
              kicker="Fale com a gente"
              lead="Pronto para"
              accent="começar?"
              light
            />
            <p>
              Conte em qual aparelho você vai assistir. Indicamos o plano,
              confirmamos a compatibilidade e orientamos a ativação.
            </p>
            {data.contactReady ? (
              <a className="lp-btn lp-btn-accent lp-btn-wide" href={contact}>
                <WhatsAppIcon />
                Conversar no WhatsApp
              </a>
            ) : (
              <p className="lp-cta-pending">
                O contato para novas assinaturas estará disponível em breve.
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
