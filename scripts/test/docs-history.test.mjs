import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCurrentState, checkSpecProse, checkTokenDescriptions } from '../lib/docs-history.mjs';

const messages = (md) => checkCurrentState(md).map((p) => `${p.line}: ${p.message}`);

test('a page stating the current state passes', () => {
  assert.deepEqual(messages('The error text reaches 4.5:1 on every surface.\nExport as PDF, CSV, image.\nIn Figma the label stays above.'), []);
  assert.deepEqual(messages('Starting or stopping a process (upload, export, sync).\nimport theme from "x";'), []);
});

test('a page telling the history of the tokens fails, line by line', () => {
  const md = [
    'Fine.',
    'The error text passes since the Figma library\'s POC2 export moved it.',
    'Since its export of 2026-11-12 its warning icon does too.',
    'Three layers, all recreated from the library as they are.',
  ].join('\n');
  const found = messages(md);
  assert.ok(found.some((m) => m.startsWith('2: "Figma library"')));
  assert.ok(found.some((m) => m.startsWith('2: "POC2"')));
  assert.ok(found.some((m) => m.startsWith('2: "since the Figma library\'s POC2 export"')));
  assert.ok(found.some((m) => m.startsWith('3: "its export of 2026-11-12"')));
  assert.ok(found.some((m) => m.startsWith('3: "Since its export"')));
  assert.ok(found.some((m) => m.startsWith('4: "recreated from"')));
  assert.ok(!found.some((m) => m.startsWith('1:')));
});

test('a ratio a value had before is history', () => {
  assert.match(messages('The border reaches 5.86:1 (it was 2.95:1).')[0], /^1: "was 2.95:1"/);
});

test('the spec prose states the current state; its decision log and changelog keep the history', () => {
  const spec = {
    summary: 'The spacing scale from the Figma library.',
    rules: [{ id: 'a', text: 'Every pair passes.' }, { id: 'b', text: 'Passes since the POC2 export.' }],
    decisions: [{ id: 'd', summary: 'Departs from the Figma library: was 2.90:1.' }],
    changelog: [{ version: '1.0.1', note: 'Follows the POC2 export.' }],
  };
  const found = checkSpecProse(spec).map((p) => `${p.pointer} ${p.message}`);
  assert.ok(found.some((m) => m.startsWith('/summary "Figma library"')));
  assert.ok(found.some((m) => m.startsWith('/rules/1/text "POC2"')));
  assert.ok(!found.some((m) => m.startsWith('/rules/0') || m.startsWith('/decisions') || m.startsWith('/changelog')));
});

test('a token description says what the token is, never where it came from', () => {
  const tree = {
    $description: 'The effect scales: opacity, blur and drop shadow.',
    opacity: {
      10: { $type: 'number', $value: 0.1, $description: '10 %' },
      20: { $type: 'number', $value: 0.2, $description: '20 % in the Figma library' },
    },
    motion: { $description: 'Not in the Figma library: added by the design system.', fast: { $value: '100ms' } },
    old: { $value: '#000', $description: 'Recreated from the export.' },
  };
  const found = checkTokenDescriptions(tree).map((p) => `${p.pointer} ${p.message}`);
  assert.ok(found.some((m) => m.startsWith('/opacity/20 "Figma library"')));
  assert.ok(found.some((m) => m.startsWith('/opacity/20 "Figma"') && m.endsWith('say what the token is')));
  assert.ok(found.some((m) => m.startsWith('/motion "Figma library"')));
  assert.ok(found.some((m) => m.startsWith('/old "Recreated from"')));
  assert.ok(!found.some((m) => m.startsWith('/opacity/10') || m.startsWith('/ ')));
});
