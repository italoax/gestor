// Linhas do registro da hospedagem: horário de Brasília + texto curto, para
// ler a inicialização e o uso de memória sem decifrar JSON.
const clock = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

export function startupLine(text: string, stream: 'out' | 'err' = 'out') {
  const line = `${clock.format(new Date())}  ${text}`;
  if (stream === 'err') console.error(line);
  else console.log(line);
}

type Details = Record<string, any>;

const mb = (value: unknown) => `${Number(value) || 0} MB`;

// Converte um evento do runtime em uma frase. Erros mantêm os detalhes técnicos
// no fim da linha, porque são o que se procura quando algo dá errado.
export function describeRuntimeEvent(event: string, data: Details) {
  const extra = (keys: string[]) => {
    const rest = Object.fromEntries(
      Object.entries(data).filter(([key]) => !keys.includes(key)),
    );
    return Object.keys(rest).length ? ` ${JSON.stringify(rest)}` : '';
  };
  const base = ['pid', 'parentPid', 'uptimeSeconds', 'rssMiB', 'threads'];
  switch (event) {
    case 'start':
      return `▶ Iniciando o Gestor IXTV (PID ${data.pid}, ${mb(data.rssMiB)}, ${data.inlineAutomations ? 'automações no backend' : data.workerEnabled ? 'automações em worker separado' : 'automações desligadas'})`;
    case 'child.started':
      return `  ${data.name} iniciado (PID ${data.childPid})`;
    case 'child.exit':
      return data.expected
        ? `  ${data.name} encerrado`
        : `✗ ${data.name} parou (PID ${data.childPid}, código ${data.code ?? '-'}, sinal ${data.signal || 'nenhum'})`;
    case 'resources': {
      const sites = (data.account || [])
        .map(
          (item: Details) =>
            `${item.domain}: ${item.processes} ${item.processes === 1 ? 'processo' : 'processos'}, ${mb(item.rssMiB)}`,
        )
        .join(' · ');
      return `  Memória após ${data.uptimeSeconds}s: ${mb(data.rssMiB)} neste processo${sites ? ` | ${sites}` : ''}`;
    }
    case 'shutdown':
      return `■ Encerrando (${data.reason}, código ${data.code})`;
    case 'exit':
      return `■ Processo ${data.pid} finalizado (código ${data.code ?? 0}, ${data.uptimeSeconds}s no ar)`;
    case 'worker.retry':
      return `! Worker indisponível; nova tentativa ${data.attempt} em ${Math.round(data.delayMs / 1000)}s`;
    case 'fatal-error':
      return `✗ Erro fatal${data.message ? `: ${data.message}` : ''}${extra([...base, 'message'])}`;
    case 'child.error':
      return `✗ Falha em ${data.name}${data.message ? `: ${data.message}` : ''}${extra([...base, 'name', 'message'])}`;
    case 'worker.start-failed':
      return `✗ Worker não iniciou${data.message ? `: ${data.message}` : ''}${extra([...base, 'message'])}`;
    default:
      return `  ${event}${extra(base)}`;
  }
}
