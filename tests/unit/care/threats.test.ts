// The threat table (docs/MY-CARE-THREAT-TESTS.md; phase F, G7) held to the plan's threats
// (docs/MY-CARE-PLAN.md 7.4): one line for each threat and none the plan lacks, each with a status,
// and every test it cites still there, title and all.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const at = (path: string) => new URL(`../../../${path}`, import.meta.url);
const read = (path: string) => readFileSync(at(path), 'utf8');

const plan = read('docs/MY-CARE-PLAN.md');
const threats = plan.slice(plan.indexOf('### 7.4 '), plan.indexOf('\n## 8. '));
const planned = [...threats.matchAll(/^\*\*(T\d+)\. /gm)].map((match) => match[1]);
const lines = [...read('docs/MY-CARE-THREAT-TESTS.md').matchAll(/^\| (T\d+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gm)].map(([, t, threat, status, tests]) => ({
  t: t!,
  threat: threat!.trim(),
  status: status!.trim(),
  tests: tests!.trim(),
}));

describe('the threat table (phase F, G7)', () => {
  it('has one line for each threat in 7.4, in order, and none the plan lacks', () => {
    expect(planned.length).toBeGreaterThanOrEqual(26);
    expect(lines.map((line) => line.t)).toEqual(planned);
  });

  it('gives each a status, and tests for each one tested', () => {
    const wrong = lines.filter(({ status, tests }) => !/^(Tested|Tested in part|Waits|None)\b/.test(status) || (/^Tested/.test(status) && !tests.includes('`')));
    expect(wrong.map((line) => line.t)).toEqual([]);
  });

  it('cites only files that are there, and test titles still in them', () => {
    const gone: string[] = [];
    for (const line of lines) {
      for (const [, path, words] of line.tests.matchAll(/`([^`]+)`(?: "([^"]+)")?/g)) {
        if (!existsSync(at(path!))) gone.push(`${line.t}: ${path}`);
        else if (words && !read(path!).includes(words)) gone.push(`${line.t}: "${words}" in ${path}`);
      }
    }
    expect(gone).toEqual([]);
  });
});
