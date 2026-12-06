// @vitest-environment jsdom
/**
 * UUID 工具交互测试。
 *
 * 覆盖组件接线：默认版本 v4、切到 v5 后出现命名空间与名称并生成版本 5
 * 的结果、切回 v4 后这两个输入消失。生成算法本身由 uuid.core.test.ts 覆盖。
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import UuidTool from './uuid';

afterEach(() => {
  cleanup();
});

/** 读取结果 textarea 的内容；为空说明查询选择器失效，直接报错。 */
function outputText(container: HTMLElement): string {
  const node = container.querySelector('.bg-uuid-output');
  if (!(node instanceof HTMLTextAreaElement)) throw new Error('找不到结果 textarea');
  return node.value;
}

describe('UuidTool', () => {
  it('默认版本是 v4', () => {
    const { container } = render(createElement(UuidTool));
    const select = screen.getByLabelText('版本');
    expect(select).toBeInstanceOf(HTMLSelectElement);
    expect((select as HTMLSelectElement).value).toBe('v4');
    expect(screen.queryByLabelText('命名空间')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '生成' }));
    const first = outputText(container).split('\n')[0];
    expect(first.charAt(14)).toBe('4');
  });

  it('切到 v5 后出现命名空间与名称，结果版本位为 5', () => {
    const { container } = render(createElement(UuidTool));
    fireEvent.change(screen.getByLabelText('版本'), { target: { value: 'v5' } });

    expect(screen.getByLabelText('命名空间')).toBeInstanceOf(HTMLSelectElement);
    expect(screen.getByLabelText('名称')).toBeInstanceOf(HTMLInputElement);

    fireEvent.change(screen.getByLabelText('名称'), { target: { value: 'www.example.com' } });
    fireEvent.click(screen.getByRole('button', { name: '生成' }));

    const lines = outputText(container).split('\n');
    expect(lines).toHaveLength(5);
    expect(lines[0]).toBe('2ed6657d-e927-568b-95e1-2665a8aea6a2');
    for (const line of lines) expect(line.charAt(14)).toBe('5');
  });

  it('切回 v4 后命名空间输入消失', () => {
    render(createElement(UuidTool));
    fireEvent.change(screen.getByLabelText('版本'), { target: { value: 'v5' } });
    expect(screen.getByLabelText('命名空间')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('版本'), { target: { value: 'v4' } });
    expect(screen.queryByLabelText('命名空间')).toBeNull();
    expect(screen.queryByLabelText('名称')).toBeNull();
  });
});
