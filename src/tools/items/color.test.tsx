// @vitest-environment jsdom
/**
 * 颜色工具测试。
 *
 * 覆盖导出的纯函数（HEX 解析、HSL→RGB 与往返、多格式 parseColor、WCAG 对比度）
 * 与组件接线：三种格式输入联动色块和 RGB/HSL 文本、非法输入进入错误态、
 * antd 取色触发器挂载，以及取色面板跟随 `context.isDark` 切换 antd 深/浅色令牌、
 * 预设色提交。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import ColorTool, {
  contrast,
  hexToRgb,
  hslToRgb,
  parseColor,
  rgbToHex,
  rgbToHsl,
  type HSL,
  type RGB,
} from './color';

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
  // antd 的浮层与滑块用 ResizeObserver 测量尺寸；jsdom 未实现，补空实现即可，
  // 面板结构不会因此缺失。
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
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

describe('hslToRgb', () => {
  it('黑白与纯绿等边界值', () => {
    expect(hslToRgb({ h: 0, s: 0, l: 0 })).toEqual({ r: 0, g: 0, b: 0 });
    expect(hslToRgb({ h: 0, s: 0, l: 100 })).toEqual({ r: 255, g: 255, b: 255 });
    expect(rgbToHex(hslToRgb({ h: 120, s: 100, l: 50 }))).toBe('#00ff00');
  });

  it('与 rgbToHsl 往返误差不超过 ±1（色相允许回绕）', () => {
    const cases: HSL[] = [
      { h: 0, s: 0, l: 0 },
      { h: 0, s: 0, l: 100 },
      { h: 120, s: 100, l: 50 },
      { h: 32, s: 51, l: 50 },
      { h: 210, s: 65, l: 20 },
      { h: 280, s: 70, l: 60 },
      { h: 359, s: 80, l: 45 },
    ];
    for (const source of cases) {
      const back = rgbToHsl(hslToRgb(source));
      expect(Math.abs(back.s - source.s)).toBeLessThanOrEqual(1);
      expect(Math.abs(back.l - source.l)).toBeLessThanOrEqual(1);
      if (source.s === 0) {
        // 灰色没有稳定色相，rgbToHsl 固定给出 0，不参与比较。
        expect(back.h).toBe(0);
      } else {
        const diff = Math.abs(back.h - source.h);
        expect(Math.min(diff, 360 - diff)).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('parseColor', () => {
  it('识别 HEX 三种写法', () => {
    expect(parseColor('#abc')).toEqual({ r: 170, g: 187, b: 204 });
    expect(parseColor('#AABBCC')).toEqual({ r: 170, g: 187, b: 204 });
    expect(parseColor('aabbcc')).toEqual({ r: 170, g: 187, b: 204 });
  });

  it('识别 RGB 三种写法并四舍五入小数通道', () => {
    const expected: RGB = { r: 192, g: 138, b: 62 };
    expect(parseColor('rgb(192, 138, 62)')).toEqual(expected);
    expect(parseColor('rgb(192 138 62)')).toEqual(expected);
    expect(parseColor('192, 138, 62')).toEqual(expected);
    expect(parseColor('rgb(191.6, 138.4, 61.5)')).toEqual(expected);
  });

  it('识别 HSL 三种写法', () => {
    // 32° / 51% / 50% 的标准换算结果，不是 #C08A3E（它的色相约 35°）。
    const expected: RGB = { r: 193, g: 132, b: 62 };
    expect(parseColor('hsl(32, 51%, 50%)')).toEqual(expected);
    expect(parseColor('hsl(32 51% 50%)')).toEqual(expected);
    expect(parseColor('32°, 51%, 50%')).toEqual(expected);
  });

  it('越界、残缺与歧义输入返回 null', () => {
    for (const input of [
      'rgb(300,0,0)',
      'hsl(0,120%,50%)',
      '',
      '1, 2',
      '#12',
      'abc def',
    ]) {
      expect(parseColor(input)).toBeNull();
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

  it('输入 RGB 后色块、HEX 统计与取色器草稿同步', () => {
    const { container } = render(createElement(ColorTool));
    const input = container.querySelector('#color-in');
    if (!(input instanceof HTMLInputElement)) throw new Error('找不到颜色输入框');

    fireEvent.change(input, { target: { value: '192, 138, 62' } });

    const swatch = container.querySelector('.bg-color-swatch');
    if (!(swatch instanceof HTMLElement)) throw new Error('找不到色块');
    expect(swatch.style.background).toBe('rgb(192, 138, 62)');
    expect(container.querySelector('.bg-color-value')?.textContent).toBe('#C08A3E');
    expect(input.value).toBe('192, 138, 62');

    const trigger = container.querySelector('.ant-color-picker-trigger');
    if (!(trigger instanceof HTMLElement)) throw new Error('找不到取色器触发器');
    expect(trigger.textContent).toContain('#C08A3E');
  });

  it('输入 HSL 后 RGB 统计按真实换算值更新', () => {
    const { container } = render(createElement(ColorTool));
    const input = container.querySelector('#color-in');
    if (!(input instanceof HTMLInputElement)) throw new Error('找不到颜色输入框');

    fireEvent.change(input, { target: { value: '32°, 51%, 50%' } });

    const stats = [...container.querySelectorAll('.bg-color-value-md')].map(
      (node) => node.textContent,
    );
    expect(stats[0]).toBe('193, 132, 62');
  });

  it('非法颜色值出现新错误文案与格式示例，结果区消失', () => {
    const { container } = render(createElement(ColorTool));
    const input = container.querySelector('#color-in');
    if (!(input instanceof HTMLInputElement)) throw new Error('找不到颜色输入框');

    fireEvent.change(input, { target: { value: '#12' } });

    expect(container.querySelector('.bg-err')?.textContent).toBe(
      '无法识别这个颜色值（支持 HEX、RGB、HSL）。',
    );
    expect(container.querySelector('.bg-color-hint')?.textContent).toBe(
      'HEX #C08A3E · RGB 192, 138, 62 · HSL 32°, 51%, 50%',
    );
    expect(container.querySelector('.bg-color-swatch')).toBeNull();
    expect(container.querySelector('.bg-color-value-md')).toBeNull();
  });

  it('半成品输入只提示错误，不抛异常也不清空取色器草稿', () => {
    const { container } = render(createElement(ColorTool));
    const input = container.querySelector('#color-in');
    if (!(input instanceof HTMLInputElement)) throw new Error('找不到颜色输入框');

    fireEvent.change(input, { target: { value: 'rgb(19' } });

    expect(container.querySelector('.bg-err')).not.toBeNull();
    const trigger = container.querySelector('.ant-color-picker-trigger');
    if (!(trigger instanceof HTMLElement)) throw new Error('找不到取色器触发器');
    expect(trigger.textContent).toContain('#C08A3E');
  });

  it('挂载 antd 取色触发器', () => {
    render(createElement(ColorTool));
    expect(document.querySelector('.ant-color-picker-trigger')).not.toBeNull();
  });
});

/**
 * 点开取色面板，返回挂到 body 上的面板根节点。
 *
 * antd Popover 在点击后同步挂载（动画只影响类名），因此可以直接断言。
 */
function openPickerPanel(): HTMLElement {
  const trigger = document.querySelector('.ant-color-picker-trigger');
  if (!(trigger instanceof HTMLElement)) throw new Error('找不到取色器触发器');
  fireEvent.click(trigger);
  const panel = document.querySelector('.ant-color-picker-panel');
  if (!(panel instanceof HTMLElement)) throw new Error('取色面板没有弹出');
  return panel;
}

/**
 * 读取取色浮层上某个 antd CSS 变量的生效值。
 *
 * antd v6 默认开启 CSS 变量模式，主题令牌以变量形式声明在 `.ant-popover` 上；
 * jsdom 的 getComputedStyle 能解析同文档 style 标签里的自定义属性，所以这里
 * 读到的就是当前算法产出的值，而不是写死的常量。
 */
function pickerVar(panel: HTMLElement, name: string): string {
  const popover = panel.closest('.ant-popover');
  if (!(popover instanceof HTMLElement)) throw new Error('找不到取色浮层');
  return getComputedStyle(popover).getPropertyValue(name).trim();
}

describe('ColorTool 主题', () => {
  it('深色上下文让 antd 弹出层切到深色令牌，浅色上下文用默认令牌', () => {
    const dark = render(<ColorTool context={{ isDark: true }} />);
    const darkPanel = openPickerPanel();
    // 以下具体值来自 antd 6.7.2 的 darkAlgorithm：colorBgElevated = #1f1f1f。
    expect(pickerVar(darkPanel, '--ant-color-bg-elevated')).toBe('#1f1f1f');
    expect(pickerVar(darkPanel, '--ant-color-text')).toBe('rgba(255,255,255,0.85)');
    dark.unmount();

    const light = render(<ColorTool context={{ isDark: false }} />);
    const lightPanel = openPickerPanel();
    // defaultAlgorithm：colorBgElevated = #ffffff。两次渲染的值必须不同。
    expect(pickerVar(lightPanel, '--ant-color-bg-elevated')).toBe('#ffffff');
    expect(pickerVar(lightPanel, '--ant-color-text')).toBe('rgba(0,0,0,0.88)');
    light.unmount();
  });
});

describe('ColorTool 取色提交', () => {
  it('点选预设色后把该色提交到 HEX 输入框', () => {
    const { container } = render(createElement(ColorTool));
    openPickerPanel();

    const swatches = document.querySelectorAll('.ant-color-picker-presets-color');
    expect(swatches).toHaveLength(5);
    const black = swatches[4];
    if (!(black instanceof HTMLElement)) throw new Error('找不到第五个预设色');
    fireEvent.click(black);

    const input = container.querySelector('#color-in');
    if (!(input instanceof HTMLInputElement)) throw new Error('找不到 HEX 输入框');
    expect(input.value).toBe('#000000');
    expect(container.querySelector('.bg-color-swatch')).not.toBeNull();
  });
});
