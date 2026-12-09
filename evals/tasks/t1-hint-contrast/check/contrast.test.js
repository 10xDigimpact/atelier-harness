import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../public/styles.css', import.meta.url), 'utf8');
const token = (name) => css.match(new RegExp(`--${name}\\s*:\\s*([^;]+);`))?.[1].trim().toLowerCase();

// WCAG 2.2 relative luminance and contrast ratio: https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio
function luminance(hex) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map(c => c + c).join('') : h;
  const [r, g, b] = [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

test('hint text (--muted on --bg) passes AA for body text', () => {
  const muted = token('muted'), bg = token('bg');
  assert.match(muted ?? '', /^#[0-9a-f]{3,6}$/, `--muted is ${muted}`);
  assert.ok(contrast(muted, bg) >= 4.5, `contrast ${contrast(muted, bg).toFixed(2)}:1`);
});

test('hints still use the --muted token', () => {
  assert.match(css, /\.hint\s*\{[^}]*color:\s*var\(--muted\)/);
});

test('no other colour token changed', () => {
  assert.deepEqual(
    { bg: token('bg'), ink: token('ink'), accent: token('accent'), 'accent-ink': token('accent-ink') },
    { bg: '#ffffff', ink: '#1d1d1f', accent: '#0b5cad', 'accent-ink': '#ffffff' });
});
