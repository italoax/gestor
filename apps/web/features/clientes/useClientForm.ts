import { useRef, useState } from 'react';
import { confirmFormSubmission } from '../../lib/browser/panel-feedback.ts';

const preferenceKeys = {
  message: 'pref-enviar-msg',
  template: 'pref-msg-template-id',
};
function readPreference(key, fallback = '') {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
function savePreference(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

// Os campos nativos são não controlados; React controla a seleção, as abas,
// preferências, visibilidade e erros. As máscaras compartilhadas usam o mesmo ref.
export function useClientForm(trial = false) {
  const ref = useRef(null);
  const [servers, setServers] = useState([]);
  const [editing, setEditing] = useState(false);
  // Se cada conta já tem senha salva (para mostrar •••• e buscar ao clicar em Mostrar).
  const [savedPasswords, setSavedPasswords] = useState({
    main: false,
    additional: false,
  });
  const [clientId, setClientId] = useState('');
  const [status, setStatus] = useState(trial ? 'Teste' : 'Ativo');
  const [tab, setTab] = useState('dados');
  const [total, setTotal] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sendMessage, setSendMessage] = useState(false);
  const [template, setTemplate] = useState('');
  const additional = servers.length === 2;
  const tools = () => window.gestorClientFieldTools;

  function validationMessage(field: HTMLInputElement) {
    if (field.matches(':disabled')) return '';
    const label = field.dataset.fieldLabel || 'este campo';
    if (!field.value.trim()) {
      if (field.name === 'nome') return 'Informe o nome do cliente.';
      if (field.name === 'telefone') return 'Informe o número do WhatsApp.';
      if (field.name === 'servidor') return 'Selecione um servidor.';
      return field.tagName === 'SELECT'
        ? `Selecione uma opção para ${label}.`
        : `Preencha o campo ${label}.`;
    }
    if (field.checkValidity()) return '';
    if (field.hasAttribute('data-date-mask'))
      return 'Informe uma data válida no formato dd/mm/aaaa.';
    if (field.type === 'number')
      return `Informe um valor válido, a partir de ${field.min || '0'}.`;
    return `Confira o valor de ${label.toLocaleLowerCase('pt-BR')}.`;
  }
  function revalidateField(field: HTMLInputElement) {
    if (!field.name) return;
    setErrors((current) => {
      if (!Object.hasOwn(current, field.name)) return current;
      const message = validationMessage(field);
      if (message === current[field.name]) return current;
      const next = { ...current };
      if (message) next[field.name] = message;
      else delete next[field.name];
      return next;
    });
  }

  function setField(name, value: string | number = '') {
    const input = ref.current?.elements.namedItem(name) as HTMLSelectElement;
    if (!input) return;
    const text = String(value ?? '');
    if (
      input.tagName === 'SELECT' &&
      text &&
      !Array.from(input.options).some((o) => o.value === text)
    ) {
      const option = new Option(text + ' (atual)', text);
      option.dataset.fallback = '1';
      input.add(option);
    }
    if (input.hasAttribute('data-date-mask'))
      tools()?.setDateInputValue(input, text);
    else input.value = text;
  }
  function updateTotal(active = additional) {
    const form = ref.current;
    if (!form) return;
    setTotal(
      Number(form.elements.valor.value || 0) +
        (active ? Number(form.elements.adicional_valor.value || 0) : 0),
    );
  }
  function syncScreenPrice() {
    const form = ref.current;
    const base = Number(form?.dataset.valorPorTela);
    const screens = Number(form?.elements.telas.value);
    if (
      base > 0 &&
      Number.isFinite(base) &&
      screens >= 1 &&
      Number.isFinite(screens)
    )
      form.elements.valor.value = (base * screens).toFixed(2);
  }
  function onInput(event) {
    revalidateField(event.target as HTMLInputElement);
    const form = ref.current;
    if ((event.target as HTMLInputElement).name === 'valor') {
      const value = Number((event.target as HTMLInputElement).value);
      if (value > 0 && Number.isFinite(value))
        form.dataset.valorPorTela = String(
          value / Math.max(1, Number(form.elements.telas.value) || 1),
        );
    } else if ((event.target as HTMLInputElement).name === 'telas')
      syncScreenPrice();
    updateTotal();
  }
  function clearAdditional() {
    for (const name of [
      'plano',
      'valor',
      'telas',
      'vencimento',
      'user',
      'senha',
      'aplicativo',
      'dispositivo',
    ])
      setField('adicional_' + name, name === 'telas' ? 1 : '');
  }
  function restorePreferences() {
    setSendMessage(readPreference(preferenceKeys.message, '0') === '1');
    const saved = readPreference(preferenceKeys.template);
    const select = ref.current?.elements
      .template_boas_vindas as HTMLSelectElement;
    setTemplate(
      select && Array.from(select.options).some((o) => o.value === saved)
        ? saved
        : '',
    );
  }
  function reset() {
    setServers([]);
    setEditing(false);
    setSavedPasswords({ main: false, additional: false });
    setClientId('');
    setStatus(trial ? 'Teste' : 'Ativo');
    setTab('dados');
    setTotal(0);
    setErrors({});
    restorePreferences();
    if (ref.current) delete ref.current.dataset.valorPorTela;
  }
  function newClient() {
    const form = ref.current;
    if (!form) return;
    form.reset();
    (
      form.querySelectorAll(
        'option[data-fallback="1"]',
      ) as NodeListOf<HTMLInputElement>
    ).forEach((option) => option.remove());
    tools()?.setPhonePrefix(
      form.querySelector('[data-phone-prefix]') as HTMLElement,
      '+55',
    );
    setField('action', 'create_cliente');
    setField('id', '');
    setField('status', trial ? 'Teste' : 'Ativo');
  }
  function editClient(button) {
    const form = ref.current;
    if (!form) return;
    form.reset();
    (
      form.querySelectorAll(
        'option[data-fallback="1"]',
      ) as NodeListOf<HTMLInputElement>
    ).forEach((option) => option.remove());
    const fields = {
      id: 'id',
      nome: 'nome',
      user: 'user',
      status: 'status',
      vencimento: 'vencimento',
      plano: 'plano',
      servidor: 'servidor',
      valor: 'valor',
      telas: 'telas',
      forma_pagamento: 'formaPagamento',
      email: 'email',
      captacao: 'captacao',
      indicado_por: 'indicadoPor',
      aniversario: 'aniversario',
      link_m3u: 'linkM3u',
      time_cliente: 'timeCliente',
      telefone_secundario: 'telefoneSecundario',
      observacoes: 'observacoes',
      data_inicio: 'dataInicio',
      hora_vencimento: 'horaVencimento',
      pontos_fidelidade: 'pontos',
      dispositivo: 'dispositivo',
      aplicativo: 'aplicativo',
    };
    for (const [name, attribute] of Object.entries(fields))
      setField(name, button.dataset[attribute] || '');
    setField('action', 'update_cliente');
    const phone = tools();
    const telephone = button.dataset.telefone || '';
    if (phone) {
      const prefix = phone.findPrefixFromPhone(telephone);
      phone.setPhonePrefix(
        form.querySelector('[data-phone-prefix]') as HTMLElement,
        prefix,
      );
      form.elements.telefone.value = phone.stripPhonePrefix(telephone, prefix);
      phone.formatPhoneInput(form.elements.telefone);
    } else setField('telefone', telephone);
    let extra = null;
    try {
      extra = JSON.parse(button.dataset.adicional || 'null');
    } catch {}
    const selected = [button.dataset.servidor || ''];
    // A segunda conta pode ser do mesmo servidor (ex.: duas contas UNITV).
    if (extra?.servidor && selected[0]) {
      selected.push(extra.servidor);
      for (const name of [
        'plano',
        'valor',
        'telas',
        'vencimento',
        'user',
        'aplicativo',
        'dispositivo',
      ])
        setField(
          'adicional_' + name,
          extra[name] ?? (name === 'telas' ? 1 : ''),
        );
    } else clearAdditional();
    setServers(selected.filter(Boolean));
    const value = Number(button.dataset.valor) || 0;
    if (value > 0)
      form.dataset.valorPorTela = String(
        value / Math.max(1, Number(button.dataset.telas) || 1),
      );
    const fallback = form.elements.plano.selectedOptions[0];
    if (fallback?.dataset.fallback)
      fallback.dataset.creditos = button.dataset.creditos || '0';
    setEditing(true);
    setSavedPasswords({
      main: button.dataset.temSenha === '1',
      additional: Boolean(extra?.temSenha),
    });
    setClientId(button.dataset.id || '');
    setStatus(button.dataset.status || 'Ativo');
    restorePreferences();
    updateTotal(selected.length === 2);
    (
      form.querySelector('[data-servidores-multiselect]') as HTMLDialogElement
    ).open = true;
    window.gestorSetModalState?.(
      form.closest('.modal-overlay') as HTMLElement,
      true,
    );
  }
  // Até duas contas por cliente; as duas podem ser do mesmo servidor.
  function toggleServer(name, checked) {
    const form = ref.current;
    let next = [...servers];
    if (checked) {
      if (next.includes(name) || next.length >= 2) return;
      next.push(name);
      if (next.length === 2 && !form.elements.adicional_plano.value)
        setField('adicional_plano', form.elements.plano.value);
    } else {
      // Desmarcar a primeira conta: a segunda (de outro servidor) passa a ser a principal.
      if (next[0] === name && next.length === 2 && next[1] !== name)
        promoteAdditional();
      next = next.filter((server) => server !== name);
      clearAdditional();
    }
    applyServers(next);
  }
  function addSameServerAccount() {
    const form = ref.current;
    if (servers.length !== 1) return;
    clearAdditional();
    setField('adicional_plano', form.elements.plano.value);
    applyServers([servers[0], servers[0]]);
  }
  function removeAdditional() {
    if (servers.length !== 2) return;
    clearAdditional();
    applyServers(servers.slice(0, 1));
  }
  function promoteAdditional() {
    const form = ref.current;
    for (const field of [
      'plano',
      'valor',
      'telas',
      'user',
      'aplicativo',
      'dispositivo',
      'vencimento',
    ])
      setField(field, form.elements['adicional_' + field].value);
    const value = Number(form.elements.valor.value);
    form.dataset.valorPorTela = String(
      value / Math.max(1, Number(form.elements.telas.value) || 1),
    );
  }
  function applyServers(next: string[]) {
    setServers(next);
    setErrors((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([field]) => {
          if (next.length > 0 && field === 'servidor') return false;
          if (next.length < 2 && field.startsWith('adicional_')) return false;
          return (
            next.length > 0 ||
            ![
              'plano',
              'valor',
              'telas',
              'vencimento',
              'hora_vencimento',
            ].includes(field)
          );
        }),
      ),
    );
    setField('servidor', next[0] || '');
    setField('adicional_servidor', next[1] || '');
    syncScreenPrice();
    updateTotal(next.length === 2);
  }
  function onChange(event) {
    const input = event.target as HTMLInputElement;
    revalidateField(input);
    if (input.name === 'telas') syncScreenPrice();
    if (input.name === 'enviar_boas_vindas') {
      setSendMessage(input.checked);
      savePreference(preferenceKeys.message, input.checked ? '1' : '0');
    }
    if (input.name === 'template_boas_vindas') {
      setTemplate(input.value);
      savePreference(preferenceKeys.template, input.value);
    }
    if (
      input.name === 'plano' &&
      additional &&
      !ref.current.elements.adicional_plano.value
    )
      setField('adicional_plano', input.value);
    updateTotal();
  }
  function onSubmit(event) {
    const form = ref.current;
    const invalid = Array.from(
      form.querySelectorAll(
        '[data-required="1"]',
      ) as NodeListOf<HTMLInputElement>,
    ).filter((field) => Boolean(validationMessage(field)));
    const nextErrors: Record<string, any> = {};
    for (const field of invalid)
      nextErrors[field.name] = validationMessage(field);
    setErrors(nextErrors);
    if (!invalid.length) return;
    event.preventDefault();
    focusField(invalid[0].name);
  }
  function focusField(name: string) {
    const field = ref.current?.elements.namedItem(name) as HTMLInputElement;
    if (!field) return;
    setTab(field.dataset.tab || 'dados');
    requestAnimationFrame(() => {
      const target = field.hidden
        ? (ref.current.querySelector('[data-servidores-resumo]') as HTMLElement)
        : field;
      let details = target?.closest('details');
      while (details) {
        details.open = true;
        details = details.parentElement?.closest('details');
      }
      target?.focus();
    });
  }
  function onPageClick(event) {
    const button = (event.target as HTMLInputElement).closest(
      'button',
    ) as HTMLButtonElement;
    if (!button) return;
    if (button.matches('.edit-cliente')) editClient(button);
    else if (button.matches('[data-open-modal="modal-add-cliente"]'))
      newClient();
  }
  function onPageSubmit(event) {
    if (
      (event.target as HTMLInputElement).matches('form.delete-cliente') &&
      !confirmFormSubmission(event, 'Deseja apagar este cliente?')
    )
      event.preventDefault();
  }
  return {
    ignoreChange: () => {},
    ref,
    servers,
    additional,
    editing,
    savedPasswords,
    clientId,
    status,
    setStatus,
    tab,
    setTab,
    focusField,
    total,
    errors,
    errorCountForTab: (name: string) =>
      Object.keys(errors).filter(
        (field) => ref.current?.elements.namedItem(field)?.dataset.tab === name,
      ).length,
    sendMessage,
    template,
    reset,
    toggleServer,
    addSameServerAccount,
    removeAdditional,
    // Título de cada conta; no mesmo servidor, "UNITV · conta 1" e "UNITV · conta 2".
    accountTitle: (index: 0 | 1) => {
      const name = servers[index];
      if (!name) return index === 0 ? 'Primeiro servidor' : 'Segundo servidor';
      return servers[0] === servers[1] ? `${name} · conta ${index + 1}` : name;
    },
    onChange,
    onInput,
    onSubmit,
    onPageClick,
    onPageSubmit,
    updateTotal,
  };
}
