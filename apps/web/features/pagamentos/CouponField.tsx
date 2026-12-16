'use client';
import { formatMoney } from '../../../../shared/format.ts';

// Campo opcional de cupom nas telas de pagamento. O servidor valida o código
// ao gerar o PIX; um código inválido volta como mensagem de erro.
export function CouponField({
  id,
  className,
  inputClassName,
  disabled,
}: {
  id: string;
  className?: string;
  inputClassName?: string;
  disabled?: boolean;
}) {
  return (
    <label className={className} htmlFor={id}>
      Cupom de desconto (opcional)
      <input
        id={id}
        className={inputClassName}
        name="cupom"
        maxLength={30}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        placeholder="Se tiver, digite aqui"
        disabled={disabled}
        onInput={(event) => {
          const input = event.currentTarget;
          input.value = input.value.toUpperCase().replace(/\s+/g, '');
        }}
      />
    </label>
  );
}

export function CouponApplied({
  cupom,
  className,
}: {
  cupom?: { codigo: string; desconto: number; valorFinal: number } | null;
  className?: string;
}) {
  if (!cupom) return null;
  return (
    <p className={className} role="status">
      Cupom <strong>{cupom.codigo}</strong> aplicado: −{formatMoney(cupom.desconto)}. Total a pagar:{' '}
      <strong>{formatMoney(cupom.valorFinal)}</strong>
    </p>
  );
}
