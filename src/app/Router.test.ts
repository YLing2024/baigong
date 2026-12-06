/**
 * hash 路由解析测试。
 *
 * 只测纯函数 parseHash，不依赖 window/DOM；未知 id 由注册表判定，这里确认
 * 解析结果原样返回。
 */
import { describe, expect, it } from 'vitest';
import { parseHash } from './Router';

describe('parseHash', () => {
  it('解析普通工具路径', () => {
    expect(parseHash('#/json')).toBe('json');
  });

  it('忽略查询串', () => {
    expect(parseHash('#/json?x=1')).toBe('json');
  });

  it('目录路径返回空串', () => {
    expect(parseHash('#/')).toBe('');
  });

  it('空 hash 返回空串', () => {
    expect(parseHash('')).toBe('');
  });

  it('未知 id 原样返回', () => {
    expect(parseHash('#/not-a-tool')).toBe('not-a-tool');
  });

  it('兼容省略斜杠的写法', () => {
    expect(parseHash('#json')).toBe('json');
  });
});
