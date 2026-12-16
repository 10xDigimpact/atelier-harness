// Script approval gate for render.mjs.
//
// A market renders only when script/<market>.md says "Status: approved", unless the
// project's .atelier/config.json sets "launchScript": "auto" (the script is still
// written and saved; the render log records that it was a draft).

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';

export function findConfig(start) {
  let dir = resolve(start);
  for (;;) {
    const f = join(dir, '.atelier', 'config.json');
    if (existsSync(f)) return f;
    const up = dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

export function launchMode(start) {
  const f = findConfig(start);
  if (!f) return 'approve';
  try { return JSON.parse(readFileSync(f, 'utf8')).launchScript === 'auto' ? 'auto' : 'approve'; } catch { return 'approve'; }
}

export function scriptGate(root, market) {
  const file = join(root, 'script', `${market}.md`);
  const mode = launchMode(root);
  if (!existsSync(file)) return { ok: false, mode, message: `${market}: no script at script/${market}.md. Write it first (atelier-launch-video, step 2).` };
  const text = readFileSync(file, 'utf8');
  const status = ((text.match(/^Status:[ \t]*(\S+)/m) ?? [])[1] ?? 'draft').toLowerCase();
  const approvedBy = ((text.match(/^Approved by:[ \t]*(.+)$/m) ?? [])[1] ?? '').trim() || null;
  if (status === 'approved' && approvedBy) return { ok: true, mode, status, approvedBy, file: `script/${market}.md` };
  if (mode === 'auto') return { ok: true, mode, status: 'draft', approvedBy: null, file: `script/${market}.md`, note: 'rendered from an unapproved script ("launchScript": "auto")' };
  return { ok: false, mode, message: `${market}: script/${market}.md is not approved. Show it to the user; once they agree, set "Status: approved" and "Approved by:". To render drafts without waiting, set "launchScript": "auto" in .atelier/config.json.` };
}
