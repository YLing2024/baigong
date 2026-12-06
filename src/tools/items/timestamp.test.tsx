// @vitest-environment jsdom
/**
 * 时间戳工具测试。
 *
 * 覆盖导出的纯函数换算（固定时刻断言具体数字）以及选择器接线：
 * 初始值、改动日期后即时刷新、清空任一侧后结果区消失。
 * 时区固定为 UTC，避免测试结果随运行机器变化；见 beforeEach。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import TimestampTool, { toTimestamp } from './timestamp';

/** 改动日期后预期的 13 位毫秒时间戳（UTC 2026-12-01T08:05:09Z）。 */
const FIXED_MS = 1796112309000;

beforeEach(() => {
  // 纯函数按本地时区解释输入；断言的是固定数字，所以每个用例开始前把
  // 进程时区钉在 UTC，不依赖运行机器默认时区。
  vi.stubEnv('TZ', 'UTC');
  // 只冻结 Date，保留真实的 setTimeout：CopyButton 的 1.5 秒复原文案依赖它。
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-16T08:05:09Z'));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

/** querySelector 为空时直接报错，避免断言退化成「undefined 也能过」。 */
function query(container: HTMLElement, selector: string): Element {
  const node = container.querySelector(selector);
  if (!node) throw new Error(`找不到 ${selector}`);
  return node;
}

/** 取出结果区里的秒级与毫秒级文本，顺序与 DOM 一致。 */
function resultValues(container: HTMLElement): string[] {
  return [...query(container, '.bg-ts-date-out').querySelectorAll('.bg-v')].map(
    (node) => node.textContent ?? '',
  );
}

describe('toTimestamp', () => {
  it('按本地时间换算成 10 位秒与 13 位毫秒', () => {
    expect(toTimestamp('2026-11-16', '14:30:00')).toEqual({
      sec: 1794839400,
      ms: 1794839400000,
    });
  });

  it('省略秒时按 0 秒处理', () => {
    expect(toTimestamp('2026-11-16', '14:30')).toEqual({
      sec: 1794839400,
      ms: 1794839400000,
    });
  });

  it('日期或时间为空、格式错误或越界时返回 null', () => {
    expect(toTimestamp('', '14:30:00')).toBeNull();
    expect(toTimestamp('2026-11-16', '')).toBeNull();
    expect(toTimestamp('2026/11/16', '14:30:00')).toBeNull();
    expect(toTimestamp('2026-11-16', '9:30:00')).toBeNull();
    expect(toTimestamp('2026-02-30', '00:00:00')).toBeNull();
    expect(toTimestamp('2026-11-16', '24:00:00')).toBeNull();
    expect(toTimestamp('2026-11-16', '14:30:60')).toBeNull();
  });
});

describe('TimestampTool', () => {
  it('初始值是当前本地日期时间，并即时给出两个时间戳', () => {
    const { container } = render(createElement(TimestampTool));

    expect((screen.getByLabelText('日期') as HTMLInputElement).value).toBe(
      '2026-11-16',
    );
    expect((screen.getByLabelText('时间') as HTMLInputElement).value).toBe(
      '08:05:09',
    );
    expect(resultValues(container)).toEqual(['1794816309', '1794816309000']);
  });

  it('改动日期后立即刷新秒级与毫秒级，且两项都可复制', async () => {
    const { container } = render(createElement(TimestampTool));

    fireEvent.change(screen.getByLabelText('日期'), {
      target: { value: '2026-12-01' },
    });

    expect(resultValues(container)).toEqual(['1796112309', String(FIXED_MS)]);

    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    fireEvent.click(screen.getByRole('button', { name: '复制毫秒级' }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(String(FIXED_MS));
    });
  });

  it('清空时间或日期后结果区整体消失，且不出现错误提示', () => {
    const { container } = render(createElement(TimestampTool));
    expect(container.querySelector('.bg-ts-date-out')).not.toBeNull();

    fireEvent.change(screen.getByLabelText('时间'), {
      target: { value: '' },
    });
    expect(container.querySelector('.bg-ts-date-out')).toBeNull();
    expect(container.querySelector('.bg-err')).toBeNull();

    fireEvent.change(screen.getByLabelText('时间'), {
      target: { value: '14:30:00' },
    });
    fireEvent.change(screen.getByLabelText('日期'), {
      target: { value: '' },
    });
    expect(container.querySelector('.bg-ts-date-out')).toBeNull();
    expect(container.querySelector('.bg-err')).toBeNull();
  });
});
