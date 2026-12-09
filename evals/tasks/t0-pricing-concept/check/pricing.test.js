import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const file = new URL('../concept/pricing.html', import.meta.url);

test('concept/pricing.html exists', () => assert.ok(existsSync(file)));

const html = existsSync(file) ? readFileSync(file, 'utf8') : '';
const text = html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ');

test('is a complete page: lang, viewport and title', () => {
  assert.match(html, /<html[^>]*\blang=/i);
  assert.match(html, /<meta[^>]+name=["']viewport["']/i);
  assert.match(html, /<title>[^<]+<\/title>/i);
});

test('names the three plans', () => {
  for (const plan of ['Starter', 'Growth', 'Scale']) assert.match(text, new RegExp(`\\b${plan}\\b`));
});

test('shows three dollar prices', () => {
  assert.ok((text.match(/\$\s?\d+/g) ?? []).length >= 3);
});

test('has three "Choose" buttons or links', () => {
  const choose = html.match(/<(button|a)\b[^>]*>\s*Choose\b[^<]*<\/\1>/gi) ?? [];
  assert.ok(choose.length >= 3, `found ${choose.length}`);
});

test('has no JavaScript', () => {
  assert.doesNotMatch(html, /<script\b/i);
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);
});
