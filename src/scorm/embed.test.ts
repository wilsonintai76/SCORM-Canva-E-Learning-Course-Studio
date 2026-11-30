import test from 'node:test';
import assert from 'node:assert/strict';
import { EMBED_SANDBOX_PRESETS, embedHostLabel, sanitizeEmbedUrl } from './embed';

test('sanitizeEmbedUrl accepts absolute http(s) URLs and normalises them', () => {
  assert.equal(sanitizeEmbedUrl('https://app.example.com/activity'), 'https://app.example.com/activity');
  assert.equal(sanitizeEmbedUrl('  http://localhost:3000/lab  '), 'http://localhost:3000/lab');
  assert.equal(sanitizeEmbedUrl('https://example.com/a b'), 'https://example.com/a%20b');
});

test('sanitizeEmbedUrl rejects script, data and relative URLs', () => {
  assert.equal(sanitizeEmbedUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeEmbedUrl('JavaScript:alert(1)'), null);
  assert.equal(sanitizeEmbedUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeEmbedUrl('file:///C:/secret.html'), null);
  assert.equal(sanitizeEmbedUrl('/relative/path.html'), null);
  assert.equal(sanitizeEmbedUrl('example.com/app'), null);
  assert.equal(sanitizeEmbedUrl(''), null);
  assert.equal(sanitizeEmbedUrl('   '), null);
});

test('embedHostLabel shows a readable host or a fallback', () => {
  assert.equal(embedHostLabel('https://www.h5p.example.org/embed/1'), 'h5p.example.org');
  assert.equal(embedHostLabel('not a url'), 'No valid URL');
});

test('sandbox presets always allow scripts but differ in scope', () => {
  assert.ok(EMBED_SANDBOX_PRESETS.default.includes('allow-scripts'));
  assert.ok(EMBED_SANDBOX_PRESETS.interactive.includes('allow-downloads'));
  assert.equal(EMBED_SANDBOX_PRESETS.strict, 'allow-scripts');
});
