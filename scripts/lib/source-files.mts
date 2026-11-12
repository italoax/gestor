import { readdirSync } from 'node:fs';
import path from 'node:path';

export function sourceFiles(
  directory: string,
  accepts: (file: string) => boolean,
  excludedDirectories: readonly string[] = [],
): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return excludedDirectories.includes(entry.name)
        ? []
        : sourceFiles(file, accepts, excludedDirectories);
    }
    return entry.isFile() && accepts(file) ? [file] : [];
  });
}
