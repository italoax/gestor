import { readFileSync } from 'node:fs';
import ejs from 'ejs';
import { viewsRoot } from '../../src/config/paths.ts';
import { sourceFiles } from '../lib/source-files.mts';

const files = sourceFiles(viewsRoot, (file) => file.endsWith('.ejs'));
for (const file of files)
  ejs.compile(readFileSync(file, 'utf8'), { filename: file });

console.log('Templates EJS verificados: ' + files.length);
