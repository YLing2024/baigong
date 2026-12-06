/**
 * JSON 词法切分测试。
 *
 * 重点是字符串边界：字符串里的花括号、冒号和转义引号一旦被当成结构标点，
 * 高亮会错位；同时覆盖数字、布尔与 null 的完整片段匹配。
 */
import { describe, expect, it } from 'vitest';
import { tokenizeJson, type JsonToken } from './json.tokenize';

/** 只保留非空白 token，断言时不受排版空格影响。 */
function meaningful(tokens: JsonToken[]): JsonToken[] {
  return tokens.filter((token) => token.kind !== 'space');
}

describe('tokenizeJson', () => {
  it('字符串里的花括号与冒号不会被切成标点', () => {
    const source = '{"a":"{x:1}","b":"}"}';
    const tokens = meaningful(tokenizeJson(source));

    expect(tokens.filter((token) => token.kind === 'punct').map((token) => token.text)).toEqual([
      '{',
      ':',
      ',',
      ':',
      '}',
    ]);
    expect(tokens.find((token) => token.text === '"{x:1}"')?.kind).toBe('string');
    expect(tokens.find((token) => token.text === '"}"')?.kind).toBe('string');
  });

  it('转义引号不会提前结束字符串', () => {
    const source = '{"quote":"a\\"b\\\\c"}';
    const tokens = meaningful(tokenizeJson(source));
    const value = tokens.find((token) => token.kind === 'string');

    expect(value?.text).toBe('"a\\"b\\\\c"');
    expect(tokens.filter((token) => token.kind === 'key').map((token) => token.text)).toEqual([
      '"quote"',
    ]);
  });

  it('数字、布尔与 null 各自成一个 token', () => {
    const tokens = meaningful(tokenizeJson('[-12.5e2,0,true,false,null]'));

    expect(tokens.map((token) => [token.kind, token.text])).toEqual([
      ['punct', '['],
      ['number', '-12.5e2'],
      ['punct', ','],
      ['number', '0'],
      ['punct', ','],
      ['boolean', 'true'],
      ['punct', ','],
      ['boolean', 'false'],
      ['punct', ','],
      ['null', 'null'],
      ['punct', ']'],
    ]);
  });

  it('键与值都带引号时靠后随冒号区分', () => {
    const tokens = meaningful(tokenizeJson('{"k":"v"}'));
    expect(tokens[1]).toEqual({ kind: 'key', text: '"k"' });
    expect(tokens[3]).toEqual({ kind: 'string', text: '"v"' });
  });

  it('无法识别的摘要字符归入 plain，文本不丢字', () => {
    const tokens = tokenizeJson('{ … } 2 项');
    expect(tokens.map((token) => token.text).join('')).toBe('{ … } 2 项');
    expect(tokens.find((token) => token.text === '\u2026')?.kind).toBe('plain');
  });
});
