// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from 'vitest';
import { copyText } from './clipboard';

/**
 * 剪贴板回退测试。
 *
 * 重点不是「复制成功」，而是「复制失败时不许抛异常」——复制被拒是常见
 * 路径（非安全上下文、用户拒绝权限），工具不该因此崩掉。
 */
describe('copyText', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('空文本直接返回 false，不清空用户剪贴板', async () => {
    await expect(copyText('')).resolves.toBe(false);
  });

  it('异步剪贴板可用时走 clipboard.writeText', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    await expect(copyText('hello')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello');
  });

  it('clipboard 被拒时回退到 execCommand，且不抛异常', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('NotAllowedError'));
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    // jsdom 没有 execCommand，显式提供并让它成功。
    document.execCommand = vi.fn().mockReturnValue(true);

    await expect(copyText('fallback')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalled();
    expect(document.execCommand).toHaveBeenCalledWith('copy');
  });

  it('两种方案都失败时返回 false 而不是抛出', async () => {
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });
    document.execCommand = vi.fn().mockReturnValue(false);

    await expect(copyText('nope')).resolves.toBe(false);
  });

  it('回退路径不会在 body 里留下临时 textarea', async () => {
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });
    document.execCommand = vi.fn().mockReturnValue(true);

    const before = document.querySelectorAll('textarea').length;
    await copyText('cleanup');
    expect(document.querySelectorAll('textarea').length).toBe(before);
  });
});
