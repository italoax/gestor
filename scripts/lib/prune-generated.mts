import { existsSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs';
import path from 'node:path';

// Remove saídas conhecidas sem origem ou fora das entradas compiladas.
// Outros arquivos, diretórios protegidos e links simbólicos não são alterados.
export function pruneGenerated({
  sourceRoot,
  outputRoot,
  extensions,
  entryPoints,
  preserve = [],
  removeEmptyDirectories = false,
}: {
  sourceRoot: string;
  outputRoot: string;
  extensions: Record<string, string[]>;
  entryPoints?: readonly string[];
  preserve?: string[];
  removeEmptyDirectories?: boolean;
}) {
  const source = path.resolve(sourceRoot);
  const output = path.resolve(outputRoot);
  const sources =
    entryPoints && new Set(entryPoints.map((file) => path.resolve(file)));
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
        if (removeEmptyDirectories && readdirSync(file).length === 0)
          rmdirSync(file);
        continue;
      }
      if (!entry.isFile()) continue;
      const suffix = suffixes.find((value) => relative.endsWith(value));
      if (!suffix) continue;
      const stem = relative.slice(0, -suffix.length);
      if (
        extensions[suffix].some((extension) => {
          const file = path.join(source, stem + extension);
          return (!sources || sources.has(file)) && existsSync(file);
        })
      )
        continue;
      unlinkSync(file);
      removed.push(relative);
    }
  }
  visit(output);
  return removed;
}
