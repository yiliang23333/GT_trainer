// Keeps docs/FILE_INDEX.md's "Current Files" table in sync with the files Git tracks (or would track).
//   node scripts/file-index.mjs --write   regenerate the table and file count, keeping existing descriptions
//   node scripts/file-index.mjs --check   exit 1 if the table, count or descriptions are out of date (CI)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TODO = 'TODO: 补充一句话说明 / describe this file';
const FILES_HEADING = '## 当前文件 / Current Files';
const ROW = /^\|\s*\[([^\]]+)\]\([^)]*\)\s*\|\s*(.*?)\s*\|\s*$/;
const COUNT = /当前共 \*\*\d+ 个文件\*\*/;

/** Link from docs/FILE_INDEX.md to a repository path. */
export const linkFor = path => posix.relative('docs', path) || '.';

/** Splits the index into the text before the file table, its rows (path → description) and the text after it. */
export function parseIndex(markdown) {
  const lines = markdown.split(/\r?\n/);
  const heading = lines.indexOf(FILES_HEADING);
  if (heading < 0) throw new Error(`FILE_INDEX: missing heading "${FILES_HEADING}"`);
  let start = heading + 1;
  while (start < lines.length && !lines[start].startsWith('|')) start++;
  let end = start;
  while (end < lines.length && lines[end].startsWith('|')) end++;
  if (end - start < 2) throw new Error('FILE_INDEX: the Current Files table is missing');
  const rows = new Map();
  for (const line of lines.slice(start + 2, end)) {
    const match = ROW.exec(line);
    if (!match) throw new Error(`FILE_INDEX: unreadable row: ${line}`);
    if (rows.has(match[1])) throw new Error(`FILE_INDEX: duplicate row for ${match[1]}`);
    rows.set(match[1], match[2]);
  }
  return { before: lines.slice(0, start + 2), rows, after: lines.slice(end) };
}

/** Rebuilds the index for `files`: existing order and descriptions are kept, new files are appended with a TODO. */
export function renderIndex(markdown, files) {
  const { before, rows, after } = parseIndex(markdown);
  const present = new Set(files);
  const ordered = [...[...rows.keys()].filter(path => present.has(path)), ...files.filter(path => !rows.has(path))];
  const body = ordered.map(path => `| [${path}](${linkFor(path)}) | ${rows.get(path) || TODO} |`);
  const text = [...before, ...body, ...after].join('\n');
  if (!COUNT.test(text)) throw new Error('FILE_INDEX: missing the "当前共 **N 个文件**" count');
  return text.replace(COUNT, `当前共 **${files.length} 个文件**`);
}

/** Problems that make the index stale; empty when it matches `files`. */
export function checkIndex(markdown, files) {
  const { rows } = parseIndex(markdown);
  const present = new Set(files);
  const problems = [
    ...files.filter(path => !rows.has(path)).map(path => `not listed: ${path}`),
    ...[...rows.keys()].filter(path => !present.has(path)).map(path => `listed but not in the repository: ${path}`),
    ...[...rows].filter(([, text]) => !text || text.startsWith('TODO')).map(([path]) => `missing description: ${path}`)
  ];
  const count = /当前共 \*\*(\d+) 个文件\*\*/.exec(markdown);
  if (!count || Number(count[1]) !== files.length) problems.push(`file count should be ${files.length}`);
  return problems;
}

/** Tracked plus new, non-ignored files that still exist (deleted-but-unstaged files are dropped). */
export function repositoryFiles(root) {
  const output = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' });
  return [...new Set(output.split('\0').filter(Boolean))].filter(path => existsSync(resolve(root, path))).sort();
}

function main(mode) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const indexPath = resolve(root, 'docs', 'FILE_INDEX.md');
  const raw = readFileSync(indexPath, 'utf8');
  const bom = raw.startsWith('\uFEFF') ? '\uFEFF' : '';
  const markdown = raw.slice(bom.length);
  const files = repositoryFiles(root);
  if (mode === '--write') {
    const next = renderIndex(markdown, files);
    if (next !== markdown.replace(/\r\n/g, '\n')) writeFileSync(indexPath, bom + next);
    const todo = checkIndex(next, files).filter(problem => problem.startsWith('missing description'));
    console.log(`FILE_INDEX: ${files.length} files.${todo.length ? ` Fill in ${todo.length} TODO description(s).` : ''}`);
    return;
  }
  if (mode === '--check') {
    const problems = checkIndex(markdown, files);
    if (problems.length) {
      console.error(`docs/FILE_INDEX.md is out of date (run npm run docs:index, then describe new files):\n- ${problems.join('\n- ')}`);
      process.exitCode = 1;
    } else console.log(`FILE_INDEX: in sync (${files.length} files).`);
    return;
  }
  console.error('Usage: node scripts/file-index.mjs --write|--check');
  process.exitCode = 2;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv[2]);
