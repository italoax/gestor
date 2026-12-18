export const publicSiteFacts = {
  plans: [
    {
      name: 'Plano Android',
      monthlyPrice: 25,
      currency: 'BRL',
      summary:
        'Plano mensal para celulares, tablets, TV Box e aparelhos Android TV compatíveis, além de Fire TV com Fire OS. A compatibilidade depende do modelo e do aplicativo.',
    },
    {
      name: 'Plano iPhone e Smart TV',
      monthlyPrice: 30,
      currency: 'BRL',
      summary:
        'Plano mensal para aparelhos que não usam Android, como iPhone (iOS), Fire TV com Vega OS, Xbox, Smart TVs Samsung e LG e Roku. A compatibilidade depende do modelo, sistema e aplicativo; confirme com o atendimento.',
    },
  ],
  // Exibidas na página inicial e publicadas no JSON-LD (FAQPage) com o mesmo
  // texto. Mantenha as quatro nesta ordem: a página lê cada uma pela posição.
  faqs: [
    {
      question: 'Posso testar antes de contratar?',
      answer:
        'Sim. No plano de R$ 25, o teste é de 3 dias, desde que nunca tenha sido instalado no aparelho. No plano de R$ 30, o teste é de 4 horas. Peça o seu teste pelo WhatsApp.',
    },
    {
      question: 'Quantas telas posso usar por crédito?',
      answer:
        'Cada crédito equivale a 1 tela. Para usar mais telas, consulte o atendimento sobre a quantidade de créditos necessária.',
    },
    {
      question: 'Quanto custam os planos?',
      answer:
        'O Plano Android custa R$ 25,00 por mês e o Plano iPhone e Smart TV, R$ 30,00 por mês.',
    },
    {
      question: 'Como faço para contratar?',
      answer:
        'Escolha o plano e fale com o atendimento pelo WhatsApp. Confirmamos a compatibilidade do seu aparelho, combinamos o pagamento e enviamos as orientações para ativar.',
    },
  ],
} as const;
