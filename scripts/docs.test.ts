import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const root = resolve(fileURLToPath(import.meta.url), '../..');

function walkMarkdown(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...walkMarkdown(full));
    }
    else if (entry.name.endsWith('.md')) {
      found.push(full);
    }
  }
  return found;
}

function liveDocs(): string[] {
  return [
    ...walkMarkdown(join(root, 'docs')),
    join(root, 'README.md'),
    join(root, 'AGENTS.md'),
  ];
}

/** Relative link targets of `[label](target)`, anchors and queries stripped; code fences and URLs excluded. */
function relativeLinks(text: string): string[] {
  const withoutFences = text.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, '');
  const found: string[] = [];
  for (const match of withoutFences.matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = match[1].split('#')[0].split('?')[0];
    if (target !== '' && !/^[a-z][a-z0-9+.-]*:/i.test(target)) {
      found.push(target);
    }
  }
  return found;
}

describe('docs links', () => {
  it('every relative link in README.md, AGENTS.md and docs/**/*.md resolves', () => {
    const broken: string[] = [];
    for (const file of liveDocs()) {
      for (const target of relativeLinks(readFileSync(file, 'utf8'))) {
        if (!existsSync(resolve(dirname(file), target))) {
          broken.push(`${relative(root, file)} -> ${target}`);
        }
      }
    }
    expect(broken).toEqual([]);
  });
});
