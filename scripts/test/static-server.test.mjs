import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveRequest, serveDirectory } from '../lib/static-server.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quantum-static-'));
const write = (rel, text) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), text); };
write('index.html', 'home');
write('components/a/index.html', 'directory format');
write('components/b.html', 'file format');
write('_astro/app.css', 'body{}');
fs.mkdirSync(path.join(dir, 'components/empty'));

test('resolveRequest: a path names the file, x.html or x/index.html; nothing outside the root', () => {
  const at = (p) => { const f = resolveRequest(dir, p); return f && path.relative(dir, f); };
  assert.equal(at('/'), 'index.html');
  assert.equal(at('/components/a'), path.join('components', 'a', 'index.html'));
  assert.equal(at('/components/a/'), path.join('components', 'a', 'index.html'));
  assert.equal(at('/components/b'), path.join('components', 'b.html'));
  assert.equal(at('/components/b?x=1#y'), path.join('components', 'b.html'));
  assert.equal(at('/_astro/app.css'), path.join('_astro', 'app.css'));
  assert.equal(at('/components/c'), null);
  assert.equal(at('/components/empty'), null);
  assert.equal(at('/../etc/passwd'), null);
  assert.equal(at('/%2e%2e/%2e%2e/etc/passwd'), null);
  assert.equal(at('/%E0%A4%A'), null);
});

test('serveDirectory answers 200 with a content type and 404 for a missing page', async () => {
  const server = await serveDirectory(dir);
  try {
    const ok = await fetch(`${server.url}/components/b`);
    assert.equal(ok.status, 200);
    assert.match(ok.headers.get('content-type'), /text\/html/);
    assert.equal(await ok.text(), 'file format');
    assert.equal((await fetch(`${server.url}/components/c`)).status, 404);
  } finally {
    await server.close();
  }
});
