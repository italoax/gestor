import { existsSync, readdirSync, unlinkSync } from 'node:fs';
import path from 'node:path';

// Remove somente saídas conhecidas sem origem correspondente. Outros arquivos,
// diretórios protegidos e links simbólicos não são alterados.
export function pruneGenerated({
  sourceRoot,
  outputRoot,
  extensions,
  preserve = [],
}: {
  sourceRoot: string;
  outputRoot: string;
  extensions: Record<string, string[]>;
  preserve?: string[];
}) {
  const source = path.resolve(sourceRoot);
  const output = path.resolve(outputRoot);
  if (!existsSync(output)) return [];
  const removed: string[] = [];
  const suffixes = Object.keys(extensions).sort((a, b) => b.length - a.length);
  function visit(directory: string) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      const relative = path.relative(output, file);
      if (path.isAbsolute(relative) || relative.split(path.sep).includes('..'))
        throw new Error('Saída gerada fora do diretório de compilação.');
      if (
        entry.isSymbolicLink() ||
        preserve.some(
          (name) => relative === name || relative.startsWith(name + path.sep),
        )
      )
        continue;
      if (entry.isDirectory()) {
        visit(file);
        continue;
      }
      if (!entry.isFile()) continue;
      const suffix = suffixes.find((value) => relative.endsWith(value));
      if (!suffix) continue;
      const stem = relative.slice(0, -suffix.length);
      if (
        extensions[suffix].some((extension) =>
          existsSync(path.join(source, stem + extension)),
        )
      )
        continue;
      unlinkSync(file);
      removed.push(relative);
    }
  }
  visit(output);
  return removed;
}
