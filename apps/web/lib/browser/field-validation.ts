// Avisos de validação dentro dos modais. O balão nativo do navegador aparece
// solto sobre a página, some ao rolar e às vezes aponta para fora do campo (ou
// para uma aba oculta). Aqui ele é trocado por um aviso abaixo do próprio campo,
// no mesmo estilo dos erros vindos do servidor.

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const scope = 'dialog, .modal-overlay';
const invalidAttr = 'data-field-invalid';
export const fieldErrorsEvent = 'gestor:field-errors';

function isField(target: EventTarget | null): target is Field {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLSelectElement ||
    target instanceof HTMLTextAreaElement
  );
}

function brDate(value: string) {
  const [date, time] = value.split('T');
  const [year, month, day] = date.split('-');
  if (!day) return value;
  return `${day}/${month}/${year}${time ? ` às ${time.slice(0, 5)}` : ''}`;
}

function limit(field: Field, value: string) {
  return /^(date|datetime-local)$/.test(field.type) ? brDate(value) : value;
}

export function fieldMessage(field: Field) {
  const { validity } = field;
  const input = field as HTMLInputElement;
  if (validity.customError) return field.validationMessage;
  if (validity.valueMissing) {
    if (field instanceof HTMLSelectElement) return 'Escolha uma opção.';
    if (input.type === 'checkbox' || input.type === 'radio')
      return 'Marque uma opção.';
    if (input.type === 'file') return 'Escolha um arquivo.';
    return 'Preencha este campo.';
  }
  if (validity.badInput) return 'Valor inválido. Confira o que foi digitado.';
  if (validity.typeMismatch) {
    if (input.type === 'email') return 'Informe um e-mail válido.';
    if (input.type === 'url') return 'Informe um link completo, com https://.';
    return 'Formato inválido.';
  }
  if (validity.patternMismatch) return field.title || 'Formato inválido.';
  if (validity.tooShort)
    return `Use pelo menos ${input.minLength} caracteres.`;
  if (validity.tooLong) return `Use no máximo ${input.maxLength} caracteres.`;
  if (validity.rangeUnderflow) {
    if (input.type === 'time') return `Escolha um horário a partir de ${input.min}.`;
    return /date/.test(input.type)
      ? `Escolha a partir de ${limit(field, input.min)}.`
      : `Use um valor a partir de ${input.min}.`;
  }
  if (validity.rangeOverflow) {
    if (input.type === 'time') return `Escolha um horário até ${input.max}.`;
    return /date/.test(input.type)
      ? `Escolha até ${limit(field, input.max)}.`
      : `Use um valor até ${input.max}.`;
  }
  if (validity.stepMismatch) return 'Valor fora do intervalo permitido.';
  return field.validationMessage || 'Confira este campo.';
}

// O aviso fica logo abaixo do controle (antes das dicas do campo). Em grupos
// como senha com botão, ele vai depois do grupo inteiro, não dentro dele.
function messageSlot(field: Field) {
  const container =
    field.closest<HTMLElement>('.field') || field.parentElement;
  let anchor: HTMLElement = field;
  while (anchor.parentElement && anchor.parentElement !== container)
    anchor = anchor.parentElement;
  return { container, anchor };
}

function messageFor(field: Field) {
  const id = field.getAttribute('data-field-error-id');
  return id ? document.getElementById(id) : null;
}

let sequence = 0;
function showError(field: Field) {
  const text = fieldMessage(field);
  let message = messageFor(field);
  if (!message) {
    const { anchor } = messageSlot(field);
    message = document.createElement('small');
    message.className = 'field-error';
    message.id = `field-error-${++sequence}`;
    message.dataset.fieldMessage = '';
    anchor.after(message);
    field.setAttribute('data-field-error-id', message.id);
    const described = field.getAttribute('aria-describedby');
    field.setAttribute(
      'aria-describedby',
      described ? `${described} ${message.id}` : message.id,
    );
  }
  if (message.textContent !== text) message.textContent = text;
  field.setAttribute('aria-invalid', 'true');
  field.setAttribute(invalidAttr, '');
  field
    .closest<HTMLElement>('.field')
    ?.classList.add('has-field-error');
}

function clearError(field: Field) {
  if (!field.hasAttribute(invalidAttr)) return;
  const message = messageFor(field);
  if (message) {
    const described = (field.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== message.id)
      .join(' ');
    if (described) field.setAttribute('aria-describedby', described);
    else field.removeAttribute('aria-describedby');
    message.remove();
  }
  field.removeAttribute('data-field-error-id');
  field.removeAttribute('aria-invalid');
  field.removeAttribute(invalidAttr);
  field
    .closest<HTMLElement>('.field')
    ?.classList.remove('has-field-error');
}

function announce(field: Field) {
  const form = field.form || field.closest('form');
  form?.dispatchEvent(new CustomEvent(fieldErrorsEvent, { bubbles: true }));
}

export function initFieldValidation({
  on,
}: {
  on: (
    target: EventTarget,
    type: string,
    handler: (event: any) => void,
    opts?: AddEventListenerOptions | boolean,
  ) => void;
}) {
  // Vários campos inválidos disparam "invalid" no mesmo envio: todos ganham
  // aviso, mas só o primeiro recebe o foco.
  let burst = false;
  on(
    document,
    'invalid',
    (event: Event) => {
      const field = event.target;
      if (!isField(field) || !field.closest(scope)) return;
      event.preventDefault();
      if (!burst) {
        // Nova tentativa de envio: some o aviso de quem já foi corrigido
        // (inclusive campos alterados por código, sem evento de digitação).
        field.form
          ?.querySelectorAll<Field>(`[${invalidAttr}]`)
          .forEach((other) => other.validity.valid && clearError(other));
      }
      showError(field);
      announce(field);
      if (burst) return;
      burst = true;
      setTimeout(() => (burst = false));
      field.closest('details:not([open])')?.setAttribute('open', '');
      // Espera a aba do campo abrir (DialogTabs) antes de focar.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (field.closest('[hidden]')) return;
          field.focus({ preventScroll: true });
          field.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }),
      );
    },
    true,
  );

  const recheck = (event: Event) => {
    const field = event.target;
    if (!isField(field) || !field.hasAttribute(invalidAttr)) return;
    if (field.validity.valid) clearError(field);
    else showError(field);
    announce(field);
  };
  on(document, 'input', recheck, true);
  on(document, 'change', recheck, true);
  on(
    document,
    'submit',
    (event: Event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      const marked = form.querySelectorAll<Field>(`[${invalidAttr}]`);
      if (!marked.length) return;
      marked.forEach((field) => clearError(field));
      form.dispatchEvent(new CustomEvent(fieldErrorsEvent, { bubbles: true }));
    },
    true,
  );
  on(
    document,
    'reset',
    (event: Event) => {
      const form = event.target as HTMLFormElement;
      if (!(form instanceof HTMLFormElement)) return;
      form
        .querySelectorAll<Field>(`[${invalidAttr}]`)
        .forEach((field) => clearError(field));
      form.dispatchEvent(new CustomEvent(fieldErrorsEvent, { bubbles: true }));
    },
    true,
  );
}
