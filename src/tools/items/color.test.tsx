// @vitest-environment jsdom
/**
 * 颜色工具测试。
 *
 * 覆盖导出的纯函数（HEX 解析、HSL→RGB 与往返、多格式 parseColor、WCAG 对比度）
 * 与组件接线：三分区默认值、任一分区输入后其它分区联动、非法通道标红、
 * 半成品不被改写、取色面板跟随 `context.isDark` 切换令牌，以及预设色提交。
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

/** 按可访问名称取输入框；找不到直接报错，避免在 null 上静默断言。 */
function inputByLabel(container: HTMLElement, label: string): HTMLInputElement {
  const input = container.querySelector(`input[aria-label="${label}"]`);
  if (!(input instanceof HTMLInputElement)) throw new Error(`找不到输入框：${label}`);
  return input;
}

/** 取输入框所在的字段容器，用于断言非法态边框。 */
function fieldBox(input: HTMLInputElement): HTMLElement {
  const box = input.closest('.bg-color-field');
  if (!(box instanceof HTMLElement)) throw new Error('输入框不在字段容器内');
  return box;
}

/** 模拟一次输入，走真实的受控 onChange 路径。 */
function typeInto(container: HTMLElement, label: string, value: string) {
  fireEvent.change(inputByLabel(container, label), { target: { value } });
}

describe('ColorTool 三分区', () => {
  it('默认渲染三个分区，HEX / RGB / HSL 取值一致', () => {
    const { container } = render(createElement(ColorTool));

    expect(container.querySelectorAll('.bg-color-section')).toHaveLength(3);
    expect(inputByLabel(container, 'HEX').value).toBe('#C08A3E');
    expect(inputByLabel(container, '红').value).toBe('192');
    expect(inputByLabel(container, '绿').value).toBe('138');
    expect(inputByLabel(container, '蓝').value).toBe('62');
    expect(inputByLabel(container, '色相').value).toBe('35');
    expect(inputByLabel(container, '饱和度').value).toBe('51');
    expect(inputByLabel(container, '明度').value).toBe('50');
    expect(container.querySelector('.bg-color-swatch')).not.toBeNull();
    expect(container.querySelector('.bg-err')).toBeNull();
  });

  it('HEX 输入后 RGB / HSL、色块与取色器同步', () => {
    const { container } = render(createElement(ColorTool));
    typeInto(container, 'HEX', '#123456');

    expect(inputByLabel(container, '红').value).toBe('18');
    expect(inputByLabel(container, '绿').value).toBe('52');
    expect(inputByLabel(container, '蓝').value).toBe('86');
    expect(inputByLabel(container, '色相').value).toBe('210');
    expect(inputByLabel(container, '饱和度').value).toBe('65');
    expect(inputByLabel(container, '明度').value).toBe('20');

    const swatch = container.querySelector('.bg-color-swatch');
    if (!(swatch instanceof HTMLElement)) throw new Error('找不到色块');
    expect(swatch.style.background).toBe('rgb(18, 52, 86)');

    const trigger = container.querySelector('.ant-color-picker-trigger');
    if (!(trigger instanceof HTMLElement)) throw new Error('找不到取色器触发器');
    expect(trigger.textContent).toContain('#123456');
  });

  it('R / G / B 填 255、0、0 后 HEX 与 HSL 变为纯红', () => {
    const { container } = render(createElement(ColorTool));
    typeInto(container, '红', '255');
    typeInto(container, '绿', '0');
    typeInto(container, '蓝', '0');

    expect(inputByLabel(container, 'HEX').value).toBe('#FF0000');
    expect(inputByLabel(container, '色相').value).toBe('0');
    expect(inputByLabel(container, '饱和度').value).toBe('100');
    expect(inputByLabel(container, '明度').value).toBe('50');
  });

  it('H / S / L 填 240、100、50 后 HEX 与 RGB 变为纯蓝', () => {
    const { container } = render(createElement(ColorTool));
    typeInto(container, '色相', '240');
    typeInto(container, '饱和度', '100');
    typeInto(container, '明度', '50');

    expect(inputByLabel(container, 'HEX').value).toBe('#0000FF');
    expect(inputByLabel(container, '红').value).toBe('0');
    expect(inputByLabel(container, '绿').value).toBe('0');
    expect(inputByLabel(container, '蓝').value).toBe('255');
  });

  it('非法通道只标红该格，其它分区保持上一个合法值', () => {
    const { container } = render(createElement(ColorTool));
    typeInto(container, '红', '300');

    expect(fieldBox(inputByLabel(container, '红')).classList).toContain(
      'bg-color-field-invalid',
    );
    expect(inputByLabel(container, 'HEX').value).toBe('#C08A3E');
    expect(inputByLabel(container, '色相').value).toBe('35');
    expect(inputByLabel(container, '饱和度').value).toBe('51');
    expect(inputByLabel(container, '明度').value).toBe('50');
    expect(container.querySelector('.bg-err')?.textContent).toBe(
      '这一格不是合法颜色值，其它分区仍显示上一个合法颜色',
    );

    const swatch = container.querySelector('.bg-color-swatch');
    if (!(swatch instanceof HTMLElement)) throw new Error('找不到色块');
    expect(swatch.style.background).toBe('rgb(192, 138, 62)');
  });

  it('半成品 HEX 不被补全，也不清空其它分区', () => {
    const { container } = render(createElement(ColorTool));
    typeInto(container, 'HEX', '#12');

    expect(inputByLabel(container, 'HEX').value).toBe('#12');
    expect(inputByLabel(container, '红').value).toBe('192');
    expect(inputByLabel(container, '绿').value).toBe('138');
    expect(inputByLabel(container, '蓝').value).toBe('62');
    expect(inputByLabel(container, '色相').value).toBe('35');
    expect(fieldBox(inputByLabel(container, 'HEX')).classList).toContain(
      'bg-color-field-invalid',
    );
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
  it('点选预设黑色后三个分区全部归零，非法标记清空', () => {
    const { container } = render(createElement(ColorTool));
    // 先制造一个非法标记，确认取色器提交会把它清掉。
    typeInto(container, 'HEX', '#12');
    openPickerPanel();

    const swatches = document.querySelectorAll('.ant-color-picker-presets-color');
    expect(swatches).toHaveLength(5);
    const black = swatches[4];
    if (!(black instanceof HTMLElement)) throw new Error('找不到第五个预设色');
    fireEvent.click(black);

    expect(inputByLabel(container, 'HEX').value).toBe('#000000');
    expect(inputByLabel(container, '红').value).toBe('0');
    expect(inputByLabel(container, '绿').value).toBe('0');
    expect(inputByLabel(container, '蓝').value).toBe('0');
    expect(inputByLabel(container, '色相').value).toBe('0');
    expect(inputByLabel(container, '饱和度').value).toBe('0');
    expect(inputByLabel(container, '明度').value).toBe('0');
    expect(container.querySelector('.bg-color-field-invalid')).toBeNull();
    expect(container.querySelector('.bg-err')).toBeNull();
  });

  it('挂载 antd 取色触发器', () => {
    render(createElement(ColorTool));
    expect(document.querySelector('.ant-color-picker-trigger')).not.toBeNull();
  });
});
