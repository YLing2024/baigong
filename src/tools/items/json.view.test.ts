// @vitest-environment jsdom
/**
 * JSON 工具交互测试。
 *
 * 覆盖纯函数之外的接线：高亮 token 是否真的渲染、折叠按钮的 aria 状态、
 * 折叠后复制内容是否仍是完整原文，以及压缩/错误/空输入三条路径。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import JsonTool from './json';
import { JSON_INDENT_WIDTH } from './json.tree';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** 通过标签找到输入框并整段替换，模拟粘贴。 */
function changeInput(value: string) {
  fireEvent.change(screen.getByLabelText('输入'), { target: { value } });
}

/** querySelector 的空值不该让断言变成「undefined 也能过」。 */
function query(container: HTMLElement, selector: string): Element {
  const node = container.querySelector(selector);
  if (!node) throw new Error(`找不到 ${selector}`);
  return node;
}

describe('JsonTool', () => {
  it('格式化后渲染高亮树，折叠后复制内容仍是完整原文', async () => {
    const { container } = render(createElement(JsonTool));
    changeInput('{"a":[1,2],"b":"{x}"}');
    fireEvent.click(screen.getByRole('button', { name: '格式化' }));

    const view = query(container, '.bg-json-view');
    expect(container.querySelectorAll('.bg-json-tok-key')).toHaveLength(2);
    expect(container.querySelectorAll('.bg-json-tok-string')).toHaveLength(1);
    expect(container.querySelectorAll('.bg-json-tok-number')).toHaveLength(2);
    expect(
      [...container.querySelectorAll('.bg-json-ln')].map((node) => node.textContent),
    ).toEqual(['1', '2', '3', '4', '5', '6', '7']);

    const rootButton = query(container, '.bg-json-fold') as HTMLButtonElement;
    expect(rootButton.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(rootButton);
    expect(rootButton.getAttribute('aria-expanded')).toBe('false');
    expect(view.textContent).toContain('{ \u2026 } 2 项');

    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    fireEvent.click(screen.getByRole('button', { name: '复制结果' }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        JSON.stringify({ a: [1, 2], b: '{x}' }, null, JSON_INDENT_WIDTH),
      );
    });
  });

  it('压缩结果保持高亮，但没有折叠按钮且全部收起被禁用', () => {
    const { container } = render(createElement(JsonTool));
    changeInput('{"a":[1,2]}');
    fireEvent.click(screen.getByRole('button', { name: '压缩' }));

    expect(
      [...container.querySelectorAll('.bg-json-view .bg-json-tok')]
        .map((node) => node.textContent)
        .join(''),
    ).toBe('{"a":[1,2]}');
    expect(container.querySelectorAll('.bg-json-fold')).toHaveLength(0);
    expect(
      (screen.getByRole('button', { name: '全部收起' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('解析失败给出行列提示，空输入不保留结果区', () => {
    const { container } = render(createElement(JsonTool));

    changeInput('{"a":1,}');
    fireEvent.click(screen.getByRole('button', { name: '格式化' }));
    expect(query(container, '.bg-err').textContent).toMatch(/第 1 行第 \d+ 列/);
    expect(container.querySelector('.bg-json-view')).toBeNull();

    changeInput('');
    fireEvent.click(screen.getByRole('button', { name: '格式化' }));
    expect(container.querySelector('.bg-err')).toBeNull();
    expect(container.querySelector('.bg-json-view')).toBeNull();
  });
});
