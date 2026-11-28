import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render } from '../src/core/render.ts';
import { MissingVariableError } from '../src/core/errors.ts';

test('render supports conditionals and loops, and rejects unknown names', () => {
  assert.equal(render('{{#if a}}Y{{/if}}{{#each xs}}{{this}},{{/each}}', { a: true, xs: ['a', 'b'] }), 'Ya,b,');
  assert.equal(render('{{#if a}}Y{{/if}}', { a: false }), '');
  assert.throws(() => render('{{nope}}', {}), MissingVariableError);
});
