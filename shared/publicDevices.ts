// Páginas públicas por aparelho (/aparelhos/<slug>). Cada página responde a
// uma busca específica ("TV online na Smart TV LG", "IPTV no Fire TV Stick")
// com o plano indicado, como conferir o modelo e cuidados antes de contratar.
// A compatibilidade segue a tabela da página inicial: altere as duas juntas.

export type DevicePlan = 'android' | 'multi';

export type PublicDevice = {
  slug: string;
  name: string;
  title: string;
  description: string;
  heading: string;
  intro: string;
  plans: DevicePlan[];
  planNote?: string;
  findModel: { path: string; detail: string };
  tips: string[];
};

// Data da última revisão do conteúdo destas páginas, usada no sitemap.
export const devicePagesUpdated = '2026-12-06';

export const devicePlans: Record<
  DevicePlan,
  { name: string; price: number; trial: string }
> = {
  android: { name: 'ixstreaming Android', price: 25, trial: '3 dias' },
  multi: { name: 'ixstreaming Multidispositivos', price: 30, trial: '4 horas' },
};

export const publicDevices: PublicDevice[] = [
  {
    slug: 'celular-android',
    name: 'Celular e tablet Android',
    title: 'TV online no celular Android | IX Streaming',
    description:
      'Assista TV online no celular ou tablet Android com a IX Streaming. Plano a partir de R$ 25 por mês, teste de 3 dias e ajuda na instalação pelo WhatsApp.',
    heading: 'TV online no celular e tablet Android',
    intro:
      'Celulares e tablets Android funcionam nos dois planos da IX Streaming. Para quem vai assistir só no Android, o plano de R$ 25 por mês costuma ser a escolha mais econômica.',
    plans: ['android', 'multi'],
    findModel: {
      path: 'Configurações > Sobre o telefone (ou Sobre o tablet)',
      detail:
        'Ali aparecem o nome do modelo e a versão do Android. Envie essas duas informações ao atendimento para confirmar a compatibilidade.',
    },
    tips: [
      'Mantenha alguns gigas livres no armazenamento para instalar e atualizar o aplicativo.',
      'No Wi-Fi, a imagem fica mais estável do que nos dados móveis, que também consomem bastante franquia em vídeo.',
      'Se usar o mesmo login em outro aparelho ao mesmo tempo, lembre que cada crédito equivale a 1 tela.',
    ],
  },
  {
    slug: 'tv-box',
    name: 'TV Box, Mi TV Stick e Mi Box',
    title: 'TV online na TV Box, Mi TV Stick e Mi Box | IX Streaming',
    description:
      'Transforme a TV em smart com TV Box, Mi TV Stick ou Mi Box e assista TV online com a IX Streaming. Plano Android de R$ 25 por mês com teste de 3 dias.',
    heading: 'TV online na TV Box, Mi TV Stick e Mi Box',
    intro:
      'Aparelhos com Android ou Android TV ligados na entrada HDMI, como TV Box, Xiaomi Mi TV Stick e Mi Box, funcionam nos dois planos. O plano Android, de R$ 25 por mês, atende bem quem assiste nesses aparelhos.',
    plans: ['android', 'multi'],
    findModel: {
      path: 'Configurações > Preferências do dispositivo > Sobre',
      detail:
        'Em algumas TV Box o caminho é Configurações > Sobre. Anote o modelo e a versão do Android e envie ao atendimento.',
    },
    tips: [
      'Prefira o cabo de rede ou o Wi-Fi de 5 GHz quando o aparelho oferecer: a imagem trava menos.',
      'TV Box com pouca memória pode ficar lenta; feche outros aplicativos antes de assistir.',
      'Ligue o aparelho na fonte original. Alimentação fraca pela USB da TV causa reinícios.',
    ],
  },
  {
    slug: 'smart-tv-android',
    name: 'Smart TV com Android TV ou Google TV',
    title: 'TV online na Smart TV Android TV e Google TV | IX Streaming',
    description:
      'Assista TV online na Smart TV com Android TV ou Google TV (TCL, Philips, Sony, AOC, Philco, Toshiba) com a IX Streaming. Plano de R$ 25 por mês.',
    heading: 'TV online na Smart TV com Android TV ou Google TV',
    intro:
      'Smart TVs com Android TV ou Google TV, comuns em marcas como TCL, Philips, Sony, AOC, Philco e Toshiba, funcionam nos dois planos. Não precisa de aparelho extra: o aplicativo é instalado na própria TV.',
    plans: ['android', 'multi'],
    findModel: {
      path: 'Configurações > Sistema > Sobre (Google TV) ou Configurações > Preferências do dispositivo > Sobre (Android TV)',
      detail:
        'Se a sua TV tem a loja Google Play, ela usa Android TV ou Google TV. Envie o modelo ao atendimento para confirmar.',
    },
    tips: [
      'Nem toda TV dessas marcas usa Android: alguns modelos usam Roku TV, VIDAA ou sistema próprio. Confira antes de contratar.',
      'Mantenha o sistema da TV atualizado para evitar falhas no aplicativo.',
      'Se a TV estiver longe do roteador, o cabo de rede deixa a transmissão mais estável.',
    ],
  },
  {
    slug: 'fire-tv',
    name: 'Fire TV Stick',
    title: 'TV online no Fire TV Stick (Fire OS e Vega OS) | IX Streaming',
    description:
      'Veja qual plano da IX Streaming funciona no seu Fire TV Stick: Fire OS a partir de R$ 25 por mês e Vega OS no plano de R$ 30. Tire dúvidas pelo WhatsApp.',
    heading: 'TV online no Fire TV Stick',
    intro:
      'O plano depende do sistema do seu Fire TV. Modelos com Fire OS funcionam no plano Android, de R$ 25 por mês. Modelos com Vega OS, como o Fire TV Stick 4K Select, usam o plano Multidispositivos, de R$ 30 por mês.',
    plans: ['android', 'multi'],
    planNote:
      'Fire OS: plano Android (R$ 25). Vega OS: plano Multidispositivos (R$ 30). No Fire OS, o plano Multidispositivos depende do modelo; consulte o atendimento.',
    findModel: {
      path: 'Configurações > Minha Fire TV > Sobre',
      detail:
        'A tela mostra o nome do aparelho e a versão do sistema. Envie uma foto dessa tela ao atendimento para saber se ele usa Fire OS ou Vega OS.',
    },
    tips: [
      'O Fire TV Stick esquenta: deixe espaço ao redor ou use o cabo extensor HDMI que vem na caixa.',
      'Use a fonte que acompanha o aparelho; a USB da TV pode não fornecer energia suficiente.',
      'Com o Wi-Fi fraco, aproxime o roteador ou use um adaptador de rede compatível.',
    ],
  },
  {
    slug: 'iphone',
    name: 'iPhone (iOS)',
    title: 'TV online no iPhone (iOS) | IX Streaming',
    description:
      'Assista TV online no iPhone com o plano Multidispositivos da IX Streaming: R$ 30 por mês e teste de 4 horas. Confirme a compatibilidade pelo WhatsApp.',
    heading: 'TV online no iPhone',
    intro:
      'No iPhone, a IX Streaming funciona com o plano Multidispositivos, de R$ 30 por mês. O mesmo plano também atende Smart TVs Samsung e LG, Roku, Xbox e aparelhos Android.',
    plans: ['multi'],
    findModel: {
      path: 'Ajustes > Geral > Sobre',
      detail:
        'Ali aparecem o nome do modelo e a versão do iOS. Informe os dois ao atendimento.',
    },
    tips: [
      'Atualize o iOS antes de instalar; versões antigas podem não ser compatíveis com o aplicativo.',
      'Faça o teste de 4 horas no Wi-Fi para avaliar a qualidade antes de contratar.',
      'Para ver na TV, confirme com o atendimento qual aparelho da sala é compatível.',
    ],
  },
  {
    slug: 'smart-tv-samsung',
    name: 'Smart TV Samsung',
    title: 'TV online na Smart TV Samsung | IX Streaming',
    description:
      'Assista TV online na Smart TV Samsung com o plano Multidispositivos da IX Streaming: R$ 30 por mês, teste de 4 horas e ajuda na instalação.',
    heading: 'TV online na Smart TV Samsung',
    intro:
      'Smart TVs Samsung funcionam com o plano Multidispositivos, de R$ 30 por mês. A compatibilidade varia com o ano e o modelo da TV, por isso o atendimento confirma antes da contratação.',
    plans: ['multi'],
    findModel: {
      path: 'Configurações > Suporte > Sobre esta TV',
      detail:
        'Anote o código do modelo (por exemplo, UN50...) e a versão do software. A etiqueta atrás da TV também traz o modelo.',
    },
    tips: [
      'TVs Samsung mais antigas podem não receber o aplicativo; envie o modelo antes de pagar.',
      'Mantenha a TV atualizada em Configurações > Suporte > Atualização de software.',
      'Se a TV estiver longe do roteador, use o cabo de rede.',
    ],
  },
  {
    slug: 'smart-tv-lg',
    name: 'Smart TV LG',
    title: 'TV online na Smart TV LG | IX Streaming',
    description:
      'Assista TV online na Smart TV LG com o plano Multidispositivos da IX Streaming: R$ 30 por mês, teste de 4 horas e atendimento pelo WhatsApp.',
    heading: 'TV online na Smart TV LG',
    intro:
      'Smart TVs LG com webOS funcionam com o plano Multidispositivos, de R$ 30 por mês. A compatibilidade depende do modelo e da versão do sistema; o atendimento confirma antes da contratação.',
    plans: ['multi'],
    findModel: {
      path: 'Configurações > Geral (ou Suporte) > Sobre esta TV',
      detail:
        'A tela mostra o modelo e a versão do webOS. Envie essas informações ao atendimento.',
    },
    tips: [
      'TVs LG mais antigas podem não receber o aplicativo; confirme o modelo antes de pagar.',
      'Ative a atualização automática do sistema para manter o aplicativo funcionando.',
      'Use o cabo de rede se o Wi-Fi da sala for fraco.',
    ],
  },
  {
    slug: 'roku',
    name: 'Roku e Roku TV',
    title: 'TV online no Roku e na Roku TV | IX Streaming',
    description:
      'Assista TV online no Roku Express, Roku Stick ou Smart TV com Roku TV usando o plano Multidispositivos da IX Streaming: R$ 30 por mês.',
    heading: 'TV online no Roku e na Roku TV',
    intro:
      'Aparelhos Roku e Smart TVs com Roku TV funcionam com o plano Multidispositivos, de R$ 30 por mês. O atendimento orienta a instalação no seu modelo.',
    plans: ['multi'],
    findModel: {
      path: 'Configurações > Sistema > Sobre',
      detail:
        'A tela mostra o modelo e a versão do software Roku. Envie essas informações ao atendimento.',
    },
    tips: [
      'Mantenha o Roku atualizado em Configurações > Sistema > Atualização do sistema.',
      'No Roku Express, deixe o aparelho à vista do controle remoto, que funciona por infravermelho.',
      'Com Wi-Fi fraco, aproxime o roteador ou prefira um modelo com entrada de rede.',
    ],
  },
  {
    slug: 'xbox',
    name: 'Xbox',
    title: 'TV online no Xbox | IX Streaming',
    description:
      'Assista TV online no Xbox com o plano Multidispositivos da IX Streaming: R$ 30 por mês, teste de 4 horas e ajuda na instalação pelo WhatsApp.',
    heading: 'TV online no Xbox',
    intro:
      'O Xbox funciona com o plano Multidispositivos, de R$ 30 por mês. É uma boa opção para quem já tem o console ligado na TV da sala.',
    plans: ['multi'],
    findModel: {
      path: 'Configurações > Sistema > Informações do console',
      detail:
        'Ali aparecem o modelo e a versão do sistema. Envie essas informações ao atendimento.',
    },
    tips: [
      'Mantenha o console atualizado antes de instalar o aplicativo.',
      'O cabo de rede costuma deixar a transmissão mais estável que o Wi-Fi.',
      'Faça o teste de 4 horas para conferir a qualidade antes de contratar.',
    ],
  },
];

export const devicePaths = publicDevices.map(
  (device) => `/aparelhos/${device.slug}`,
);

export function findPublicDevice(slug: string) {
  return publicDevices.find((device) => device.slug === slug);
}

export function deviceContactMessage(device: PublicDevice) {
  const price = Math.min(...device.plans.map((plan) => devicePlans[plan].price));
  return `Olá! Quero confirmar o plano de R$ ${price}/mês. Meu aparelho: ${device.name}. Podem confirmar a compatibilidade e orientar a instalação?`;
}
