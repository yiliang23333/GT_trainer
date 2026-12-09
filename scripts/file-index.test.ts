import { describe, expect, it } from 'vitest';
import { checkIndex, renderIndex, TODO } from './file-index.mjs';

const INDEX = [
  '# Index',
  '',
  '当前共 **2 个文件**。',
  '',
  '## 当前文件 / Current Files',
  '',
  '| 文件 | 一句话说明 |',
  '|---|---|',
  '| [README.md](../README.md) | Intro |',
  '| [src/old.ts](../src/old.ts) | Removed module |',
  '',
  'Footer'
].join('\n');

describe('FILE_INDEX generator', () => {
  it('reports unlisted, stale and undescribed files and a wrong count', () => {
    expect(checkIndex(INDEX, ['README.md', 'docs/HANDOFF.md'])).toEqual([
      'not listed: docs/HANDOFF.md',
      'listed but not in the repository: src/old.ts'
    ]);
    expect(checkIndex(INDEX, ['README.md', 'docs/HANDOFF.md', 'x.ts'])).toContain('file count should be 3');
    expect(checkIndex(INDEX, ['README.md', 'src/old.ts'])).toEqual([]);
  });

  it('keeps descriptions and order, drops removed files, appends new ones with a TODO that check rejects', () => {
    const next = renderIndex(INDEX, ['README.md', 'docs/HANDOFF.md', 'scripts/a.mjs']);
    expect(next).toContain('当前共 **3 个文件**');
    expect(next).toContain('| [README.md](../README.md) | Intro |\n| [docs/HANDOFF.md](HANDOFF.md) | ' + TODO + ' |\n| [scripts/a.mjs](../scripts/a.mjs) |');
    expect(next).not.toContain('src/old.ts');
    expect(next.endsWith('\nFooter')).toBe(true);
    expect(checkIndex(next, ['README.md', 'docs/HANDOFF.md', 'scripts/a.mjs'])).toEqual([
      'missing description: docs/HANDOFF.md',
      'missing description: scripts/a.mjs'
    ]);
  });
});
