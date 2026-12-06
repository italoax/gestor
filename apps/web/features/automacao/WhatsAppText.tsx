import { Fragment, type ReactNode } from 'react';

// Mostra o texto como o WhatsApp exibe: *negrito*, _itálico_, ~riscado~ e os
// campos {nome}, {valor}… destacados no lugar de onde entram os dados.
const pattern = /(\{[a-z_]+\})|\*([^*\n]+)\*|_([^_\n]+)_|~([^~\n]+)~/gi;

function format(text: string, keyPrefix = ''): ReactNode[] {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) parts.push(text.slice(last, index));
    const key = `${keyPrefix}${index}`;
    const [, field, bold, italic, strike] = match;
    if (field)
      parts.push(
        <span className="wa-text-field" key={key}>
          {field.slice(1, -1).replace(/_/g, ' ')}
        </span>,
      );
    else if (bold)
      parts.push(<strong key={key}>{format(bold, key + 'b')}</strong>);
    else if (italic) parts.push(<em key={key}>{format(italic, key + 'i')}</em>);
    else if (strike) parts.push(<s key={key}>{format(strike, key + 's')}</s>);
    last = index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

/** compact junta as linhas num texto corrido, para prévias curtas. */
export function WhatsAppText({
  text,
  compact = false,
}: {
  text: string;
  compact?: boolean;
}) {
  const value = String(text || '');
  if (compact) return <>{format(value.replace(/\s+/g, ' ').trim())}</>;
  return (
    <>
      {value
        .split('\n')
        .map((line, index) => (
          <Fragment key={index}>
            {index > 0 && <br />}
            {format(line, `${index}-`)}
          </Fragment>
        ))}
    </>
  );
}
