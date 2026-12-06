/**
 * 预取行为测试。
 *
 * 验证三件事：每个工具的 load 都会被调用、单个失败不影响其它工具、
 * 空闲调度不会阻塞当前任务。测试使用注入的工具列表，避免真的发起动态 import。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { prefetchAllTools, prefetchTools } from './prefetch';
import type { Tool } from './types';

let seq = 0;

function makeTool(load: Tool['load']): Tool {
  seq += 1;
  return {
    id: `test-tool-${seq}`,
    name: '测试工具',
    nameEn: 'Test',
    summary: '仅用于测试。',
    category: 'dev',
    keywords: [],
    glyph: 'T',
    load,
  };
}

function resolvedLoad() {
  return vi.fn(async () => ({ default: () => null }));
}

afterEach(() => {
  vi.useRealTimers();
});

describe('prefetchTools', () => {
  it('调用全部工具的 load，并共享缓存', async () => {
    const loads = [resolvedLoad(), resolvedLoad(), resolvedLoad()];
    const tools = loads.map((load) => makeTool(load));

    await prefetchTools(tools);
    await prefetchTools(tools);

    for (const load of loads) {
      expect(load).toHaveBeenCalledTimes(1);
    }
  });

  it('单个失败不影响其它工具', async () => {
    const failing = makeTool(
      vi.fn(async () => {
        throw new Error('故意失败');
      }),
    );
    const first = resolvedLoad();
    const second = resolvedLoad();
    const tools = [failing, makeTool(first), makeTool(second)];

    await expect(prefetchTools(tools)).resolves.toBeUndefined();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });
});

describe('prefetchAllTools', () => {
  it('通过定时器在首屏之后调度，不阻塞当前任务', async () => {
    vi.useFakeTimers();
    const load = resolvedLoad();

    prefetchAllTools([makeTool(load)]);
    expect(load).not.toHaveBeenCalled();

    await vi.runAllTimersAsync();
    expect(load).toHaveBeenCalledTimes(1);
  });
});
