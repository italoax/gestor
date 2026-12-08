// Saída do build em etapas: título numerado, linhas com ✓ e o tempo de cada
// etapa. Cores ANSI só quando NO_COLOR não está definido (a hospedagem as mostra).
const color = !process.env.NO_COLOR;
const paint = (code: string) => (text: string) =>
  color ? `\x1b[${code}m${text}\x1b[0m` : text;
export const bold = paint('1');
export const dim = paint('2');
export const green = paint('32');
export const cyan = paint('36');
export const yellow = paint('33');
export const red = paint('31');

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

export function ok(message: string) {
  console.log(`  ${green('✓')} ${message}`);
}

export function warn(message: string) {
  console.log(`  ${yellow('!')} ${message}`);
}

// Roda uma etapa: as mensagens que ela escreve com console.log ganham o ✓ e
// o recuo; erros passam sem mudança para não esconder nada.
export async function step(
  index: number,
  total: number,
  title: string,
  run: () => unknown,
) {
  console.log(`\n${cyan(bold(`[${index}/${total}]`))} ${bold(title)}`);
  const started = Date.now();
  const original = console.log;
  console.log = (...args: unknown[]) => {
    const text = args.map(String).join(' ').trim();
    if (text) original(`  ${green('✓')} ${text}`);
  };
  try {
    await run();
  } catch (error) {
    console.log = original;
    console.log(
      `  ${red('✗')} ${title} falhou depois de ${seconds(Date.now() - started)}`,
    );
    throw error;
  } finally {
    console.log = original;
  }
  console.log(dim(`  concluído em ${seconds(Date.now() - started)}`));
}

export function finish(started: number, lines: string[]) {
  const rule = '─'.repeat(52);
  console.log(`\n${green(rule)}`);
  console.log(
    `${green(bold('✓ Build pronto'))} ${dim(`em ${seconds(Date.now() - started)}`)}`,
  );
  for (const line of lines) console.log(`  ${line}`);
  console.log(green(rule));
}
