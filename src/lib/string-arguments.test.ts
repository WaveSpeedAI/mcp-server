import { describe, expect, it } from 'vitest';
import { unwrapStringArguments } from './string-arguments.js';

const call = (args: unknown) => ({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_price', arguments: args } });

describe('unwrapStringArguments', () => {
  it('unwraps a JSON-encoded object', () => {
    expect(unwrapStringArguments(call('{"model": "a/b", "input": {"duration": 5}}')).params.arguments).toEqual({
      model: 'a/b',
      input: { duration: 5 },
    });
    expect(unwrapStringArguments(call('{}')).params.arguments).toEqual({});
  });
  it('leaves everything else alone', () => {
    for (const args of ['a/b', '[1]', '{not json', 'null', { model: 'a/b' }, undefined]) {
      const m = call(args);
      expect(unwrapStringArguments(m)).toBe(m);
    }
    const other = { jsonrpc: '2.0', id: 2, method: 'tools/list', params: { arguments: '{}' } };
    expect(unwrapStringArguments(other)).toBe(other);
  });
});
