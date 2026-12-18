// Uma opção por função. Nomes antigos são aceitos apenas por compatibilidade.
export const messageVariables = [
  {
    name: 'saudacao',
    label: 'Saudação',
    group: 'Cliente',
    description: 'Bom dia, boa tarde ou boa noite, conforme o horário.',
  },
  {
    name: 'nome',
    label: 'Nome',
    group: 'Cliente',
    description: 'Nome completo do cliente.',
  },
  {
    name: 'primeiro_nome',
    label: 'Primeiro nome',
    group: 'Cliente',
    description: 'Apenas o primeiro nome do cliente.',
  },
  {
    name: 'usuario',
    label: 'Usuário',
    group: 'Cliente',
    description:
      'Usuário da conta cobrada. Fica em branco quando as duas contas vão na mesma mensagem.',
  },
  {
    name: 'senha',
    label: 'Senha',
    group: 'Cliente',
    description:
      'Senha da conta cobrada. Fica em branco quando as duas contas vão na mesma mensagem.',
  },
  {
    name: 'plano',
    label: 'Plano',
    group: 'Assinatura',
    description: 'Nome do plano contratado.',
  },
  {
    name: 'vencimento',
    label: 'Vencimento',
    group: 'Assinatura',
    description:
      'Data de vencimento da conta cobrada, ou a data das duas quando vencem juntas.',
  },
  {
    name: 'hora_vencimento',
    label: 'Horário',
    group: 'Assinatura',
    description: 'Horário de vencimento da conta ou de término do teste.',
  },
  {
    name: 'valor',
    label: 'Valor',
    group: 'Assinatura',
    description:
      'Valor da cobrança em reais. Com as duas contas na mesma mensagem, é a soma.',
  },
  {
    name: 'servidor',
    label: 'Servidor',
    group: 'Assinatura',
    description:
      'Servidor da conta. Com duas contas na mesma mensagem: os dois servidores, ou o servidor com "(2 contas)".',
  },
  {
    name: 'resumo_acessos',
    label: 'Resumo das contas',
    group: 'Assinatura',
    description:
      'Lista cada conta cobrada com o valor e o total. Não mostra usuário nem senha.',
  },
  {
    name: 'link_cliente',
    label: 'Link de renovação',
    group: 'Pagamentos',
    description: 'Link individual para o cliente renovar com Pix.',
  },
  {
    name: 'pix',
    label: 'Chave Pix',
    group: 'Pagamentos',
    description: 'Somente a chave Pix cadastrada em Configurações.',
  },
  {
    name: 'pix_bloco',
    label: 'Pix com nome',
    group: 'Pagamentos',
    description: 'Bloco de texto com o recebedor e a chave Pix.',
  },
  {
    name: 'cobranca_pix',
    label: 'Cobrança Pix',
    group: 'Pagamentos',
    description:
      'Envia uma cobrança Pix com o valor do cliente. Use sem anexo.',
  },
] as const;

const aliases: Record<string, string> = {
  nome_completo: 'nome',
  cliente: 'nome',
  user: 'usuario',
  link_pagamento: 'link_cliente',
  pagamento: 'link_cliente',
  link: 'link_cliente',
  url_renovacao: 'link_cliente',
  chave_pix: 'pix',
};
const availableNames = new Set<string>(
  messageVariables.map(({ name }) => name),
);

export function messageVariableName(value: string) {
  const name = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  return Object.hasOwn(aliases, name) ? aliases[name] : name;
}

export function normalizeMessageVariables(value: unknown) {
  return String(value ?? '').replace(
    /\{([^}]+)\}/g,
    (original, key: string) => {
      const name = messageVariableName(key);
      return availableNames.has(name) ? `{${name}}` : original;
    },
  );
}
