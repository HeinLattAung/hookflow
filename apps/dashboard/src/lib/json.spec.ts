import { describe, expect, it } from 'vitest';
import { formatJson, splitEvent } from './json';

describe('formatJson', () => {
  it('indents like JSON.stringify', () => {
    for (const value of [
      {},
      [],
      { a: [], b: {}, c: [1, [2, { d: null }]], e: true },
      { 'k"e\\y': 'a, {b}: [c] \\" \n', url: 'https://x.test/?a=1' },
      'text',
      -1.5e3,
    ]) {
      const expected = JSON.stringify(value, null, 2);
      expect(formatJson(JSON.stringify(value))).toBe(expected);
      expect(formatJson(expected)).toBe(expected);
    }
  });

  it('keeps every digit', () => {
    expect(formatJson('{"id":12345678901234567890,"price":1.10}')).toBe(
      '{\n  "id": 12345678901234567890,\n  "price": 1.10\n}',
    );
  });
});

describe('splitEvent', () => {
  it('returns the data as exact text', () => {
    const data = '{"id": 12345678901234567890, "x": {"data": 1}}';
    const text = `{"id":"1","eventType":"a.b","deliveries":[{"id":"2"}],"data":${data}}`;
    expect(splitEvent(text)).toEqual({
      event: { id: '1', eventType: 'a.b', deliveries: [{ id: '2' }] },
      data,
    });
  });
});
