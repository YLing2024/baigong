// @vitest-environment jsdom
/**
 * 颜色工具测试。
 *
 * 覆盖导出的纯函数（HEX 解析、HEX/RGB 往返、WCAG 对比度）与组件接线：
 * HEX 输入联动色块和 RGB/HSL 文本、非法输入进入错误态、antd 取色触发器挂载。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import ColorTool, { contrast, hexToRgb, rgbToHex, type RGB } from './color';

const WHITE: RGB = { r: 255, g: 255, b: 255 };
const BLACK: RGB = { r: 0, g: 0, b: 0 };

beforeEach(() => {
  // antd 的响应式尺寸会调用 matchMedia；jsdom 未实现，补一个「永不匹配」的桩，
  // 只影响尺寸断点，不影响取色器本身的渲染。
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** 解析合法 HEX；测试数据写错时立刻报错，避免后续断言在 null 上静默通过。 */
function parse(hex: string): RGB {
  const rgb = hexToRgb(hex);
  if (!rgb) throw new Error(`测试数据不是合法 HEX：${hex}`);
  return rgb;
}

describe('hexToRgb', () => {
  it('解析三位与六位写法，大小写与 # 均可省略', () => {
    expect(hexToRgb('#abc')).toEqual({ r: 170, g: 187, b: 204 });
    expect(hexToRgb('#AABBCC')).toEqual({ r: 170, g: 187, b: 204 });
    expect(hexToRgb('aabbcc')).toEqual({ r: 170, g: 187, b: 204 });
  });

  it('非法输入返回 null', () => {
    expect(hexToRgb('')).toBeNull();
    expect(hexToRgb('#abcd')).toBeNull();
    expect(hexToRgb('#gggggg')).toBeNull();
    expect(hexToRgb('12345')).toBeNull();
  });
});

describe('rgbToHex', () => {
  it('与 hexToRgb 往返一致', () => {
    for (const hex of ['#000000', '#FFFFFF', '#C08A3E', '#123456', '#7F3FBF']) {
      expect(rgbToHex(parse(hex))).toBe(hex.toLowerCase());
    }
  });
});

describe('contrast', () => {
  it('黑对白为 21:1，白对黑同值', () => {
    // 21:1 是 WCAG 对比度公式下黑白色的理论最大值。
    expect(contrast(parse('#000000'), WHITE)).toBeCloseTo(21, 2);
    expect(contrast(parse('#FFFFFF'), BLACK)).toBeCloseTo(21, 2);
  });
});

describe('ColorTool', () => {
  it('HEX 输入后色块与 RGB/HSL 文本同步更新', () => {
    const { container } = render(createElement(ColorTool));
    const input = container.querySelector('#color-in');
    if (!(input instanceof HTMLInputElement)) throw new Error('找不到 HEX 输入框');

    fireEvent.change(input, { target: { value: '#123456' } });

    const swatch = container.querySelector('.bg-color-swatch');
    if (!(swatch instanceof HTMLElement)) throw new Error('找不到色块');
    expect(swatch.style.background).toBe('rgb(18, 52, 86)');

    const stats = [...container.querySelectorAll('.bg-color-value-md')].map(
      (node) => node.textContent,
    );
    expect(stats).toEqual(['18, 52, 86', '210°, 65%, 20%']);
  });

  it('非法 HEX 出现错误文案且结果区消失', () => {
    const { container } = render(createElement(ColorTool));
    const input = container.querySelector('#color-in');
    if (!(input instanceof HTMLInputElement)) throw new Error('找不到 HEX 输入框');

    fireEvent.change(input, { target: { value: '#12' } });

    expect(container.querySelector('.bg-err')?.textContent).toBe(
      '不是合法的 HEX 颜色（支持 #abc 与 #aabbcc）。',
    );
    expect(container.querySelector('.bg-color-swatch')).toBeNull();
    expect(container.querySelector('.bg-color-value-md')).toBeNull();
  });

  it('挂载 antd 取色触发器', () => {
    render(createElement(ColorTool));
    expect(document.querySelector('.ant-color-picker-trigger')).not.toBeNull();
  });
});
