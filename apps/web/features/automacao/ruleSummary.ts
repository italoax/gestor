// Textos que descrevem quando uma regra de automação envia. Usados na tela de
// Automação e nos cards de Mensagens (para mostrar onde a mensagem é usada).
export const triggers = [
  ['Todos', 'Todos os clientes'],
  ['Vencimento', 'Antes do vencimento do plano'],
  ['Vence hoje', 'No dia do vencimento do plano'],
  ['Vencidos', 'Após vencimento do plano'],
  ['Apos cadastro', 'Após cadastro'],
  ['Fim do teste', 'Antes do término do teste'],
];
const weekDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export function ruleDays(list?: string[]) {
  const days = [...new Set((list || []).map(Number))]
    .filter((day) => day >= 0 && day <= 6)
    .sort();
  if (!days.length || days.length === 7) return 'Todos os dias';
  if (days.join() === '1,2,3,4,5') return 'Seg a sex';
  return days.map((day) => weekDays[day]).join(', ');
}
export function triggerLabel(type?: string) {
  return (
    triggers.find(
      ([value]) => value.toLowerCase() === type?.toLowerCase(),
    )?.[1] || 'Todos os clientes'
  );
}
// Quando a regra pega o cliente, em linguagem direta.
export function ruleWhen(item) {
  const amount = Number(item.periodo) || 0;
  const unit = String(item.tipoPeriodo || 'Dias').toLowerCase();
  const span = `${amount} ${amount === 1 ? unit.replace(/s$/, '') : unit}`;
  switch (String(item.tipo || '').toLowerCase()) {
    case 'vencimento':
      return `${span} antes do vencimento`;
    case 'vence hoje':
      return 'No dia do vencimento';
    case 'vencidos':
      return `${span} após o vencimento`;
    case 'apos cadastro':
      return `${span} após o cadastro`;
    case 'fim do teste':
      return `${span} antes do fim do teste`;
    default:
      return triggerLabel(item.tipo);
  }
}
