import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { projectRoot } from '../../shared/server/paths.ts';

export function readReleaseNotes(root = projectRoot) {
  try {
    const history = execFileSync(
      'git',
      ['log', '-1', '--format=%H%x00%cI%x00%s%x00%b%x1e'],
      { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    )
      .split('\x1e')
      .filter((record) => record.trim())
      .map((record) => {
        const [rawVersion, date, subject, body = ''] = record
          .trim()
          .split('\0');
        if (!rawVersion || !subject || !Number.isFinite(Date.parse(date)))
          throw new Error('Commit sem metadados válidos.');
        const prefix =
          /^(feat|fix|chore|refactor|perf|docs|style|test|build|ci)(?:\([^)]*\))?!?:\s*/i;
        const type = subject.match(prefix)?.[1]?.toLowerCase();
        const categories: Record<string, string> = {
          feat: 'Novas funcionalidades',
          fix: 'Correções',
          perf: 'Desempenho',
          style: 'Visual e organização',
          docs: 'Documentação',
          refactor: 'Melhorias',
        };
        // Preserva os parágrafos e todos os detalhes; remove apenas créditos do Git.
        const description = body
          .split(/\r?\n/)
          .filter(
            (line) => !/^(?:Signed-off-by|Co-authored-by):/i.test(line.trim()),
          )
          .join('\n')
          .trim();
        return {
          version: rawVersion,
          date,
          title: subject.replace(prefix, '').trim(),
          category: categories[type] || 'Atualização do sistema',
          description,
        };
      });
    if (!history.length) throw new Error('Histórico indisponível.');
    const latest = history[0];
    // Só vira aviso o que foi escrito para quem usa o painel: linhas
    // "Aviso: ..." no corpo do commit. Sem elas nenhum aviso aparece; a
    // mensagem técnica do commit nunca é mostrada ao usuário.
    const changes = latest.description
      .split(/\r?\n/)
      .map((line) => line.match(/^\s*aviso:\s*(.+)$/i)?.[1]?.trim())
      .filter((line): line is string => Boolean(line));
    return {
      ...latest,
      title: 'Novidades do painel',
      description: changes.join('\n'),
      changes,
      history,
    };
  } catch {
    // Builds sem o histórico Git não exibem aviso.
    return {
      version: 'release',
      date: null,
      title: 'Novidades do painel',
      category: 'Atualização do sistema',
      description: '',
      changes: [],
    };
  }
}

export function writeReleaseNotes() {
  const output = path.join(projectRoot, 'public');
  mkdirSync(output, { recursive: true });
  writeFileSync(
    path.join(output, 'updates.json'),
    JSON.stringify(readReleaseNotes(), null, 2) + '\n',
  );
}
