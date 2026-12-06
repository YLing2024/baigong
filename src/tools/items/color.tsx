/**
 * 颜色工具：HEX 输入、取色、RGB/HSL 展示与 WCAG 对比度。
 *
 * 取色控件来自 antd ColorPicker —— 这是全站唯一使用 antd 的地方，
 * 依赖只随本工具的动态 chunk 加载，不会进入首屏。
 * HEX 字符串是唯一事实来源，其余数值全部由它派生。
 */
import { useMemo, useState } from 'react';
import { ColorPicker, ConfigProvider, theme } from 'antd';
import type { ColorPickerProps } from 'antd';
import './color.css';

/** 8 位 sRGB 三通道颜色，通道取值范围 0–255。 */
export interface RGB {
  r: number;
  g: number;
  b: number;
}

/**
 * 把 HEX 字符串解析成 RGB。
 *
 * 接受 `#abc` 与 `#aabbcc`（`#` 可省略、大小写不敏感）。
 * 非法输入返回 `null`，调用方据此显示错误提示，而不是拿到一个假颜色。
 */
export function hexToRgb(hex: string): RGB | null {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

/**
 * 把 RGB 转成小写 `#rrggbb`。
 *
 * 通道四舍五入并补零，保证 `hexToRgb(rgbToHex(x))` 的误差不超过 0.5。
 */
export function rgbToHex({ r, g, b }: RGB): string {
  return (
    '#' +
    [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
  );
}

function rgbToHsl({ r, g, b }: RGB) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
    else if (max === gn) h = ((bn - rn) / d + 2) / 6;
    else h = ((rn - gn) / d + 4) / 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

/** WCAG 2.1 相对亮度：先对每个通道做 sRGB 线性化，再按 0.2126/0.7152/0.0722 加权。 */
function luminance({ r, g, b }: RGB): number {
  const f = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/**
 * 计算两个颜色在 sRGB 下的 WCAG 2.1 对比度，范围 1–21。
 *
 * 公式来自 WCAG 2.1「relative luminance」定义；调用方用 4.5 / 3
 * 分别判定 AA 普通文本与 AA 大号文本（SC 1.4.3）。
 */
export function contrast(a: RGB, b: RGB): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

const WHITE: RGB = { r: 255, g: 255, b: 255 };
const BLACK: RGB = { r: 0, g: 0, b: 0 };

/**
 * 预设只给站点既有色与黑白，避免在面板里堆一整墙推荐色。
 *
 * 提到模块级以保持引用稳定，避免每次渲染都让 antd 重新处理一份新数组；
 * 类型取自 ColorPickerProps，antd 包入口未单独导出 PresetsItem。
 */
const PRESETS: NonNullable<ColorPickerProps['presets']> = [
  { label: '常用', colors: ['#C08A3E', '#171A21', '#F5F0E6', '#FFFFFF', '#000000'] },
];

const DEFAULT_HEX = '#C08A3E';

/** ToolHost 注入的上下文；`isDark` 随 `<html data-theme>` 变化。 */
export interface ColorToolProps {
  /** 站点是否为深色主题；缺省按浅色处理，便于单独渲染与测试。 */
  context?: { isDark: boolean };
}

/**
 * 颜色工具面板。
 *
 * `hex` 是提交态（驱动统计与 HEX 输入框），`pickerHex` 是取色器草稿态：
 * 拖动过程中只更新草稿，松手/确认后才回写 `hex`，避免输入框被刷成半成品值。
 *
 * 面板其余部分是站点原生样式，只有 ColorPicker 外面包了 ConfigProvider，
 * 让 antd 弹出层跟随深浅色，同时不把 antd 变量扩散到统计块。
 */
export default function ColorTool({ context }: ColorToolProps = {}) {
  const [hex, setHex] = useState(DEFAULT_HEX);
  const [pickerHex, setPickerHex] = useState(DEFAULT_HEX);
  const isDark = context?.isDark ?? false;

  /**
   * 主题对象按 isDark 缓存：antd 的 ConfigProvider 以 theme 引用为依赖，
   * 每次渲染新建对象会重复做一遍主题合并。
   */
  const antdTheme = useMemo(
    () => ({ algorithm: isDark ? theme.darkAlgorithm : theme.defaultAlgorithm }),
    [isDark],
  );

  const rgb = useMemo(() => hexToRgb(hex), [hex]);
  const hsl = rgb ? rgbToHsl(rgb) : null;
  const crWhite = rgb ? contrast(rgb, WHITE) : 0;
  const crBlack = rgb ? contrast(rgb, BLACK) : 0;

  /** 手输 HEX 时同步取色器；非法值保留上一次合法颜色，不打断用户输入。 */
  const handleHexInput = (value: string) => {
    setHex(value);
    const parsed = hexToRgb(value);
    if (parsed) setPickerHex(rgbToHex(parsed).toUpperCase());
  };

  /** 取色过程中的草稿值：只驱动取色器自身，不动统计区。 */
  const handlePickerChange: NonNullable<ColorPickerProps['onChange']> = (color) => {
    setPickerHex('#' + color.toHex().toUpperCase());
  };

  /**
   * 松手 / 选中预设后才提交到 `hex`。
   *
   * 草稿态已由 onChange 同步到同一值（antd 对预设点击也会先发 onChange），
   * 这里不重复写 pickerHex，避免一次操作触发两轮 setState。
   */
  const handlePickerComplete: NonNullable<ColorPickerProps['onChangeComplete']> = (color) => {
    setHex('#' + color.toHex().toUpperCase());
  };

  return (
    <div className="bg-panel">
      <label className="bg-field-label" htmlFor="color-in">
        HEX
      </label>
      <div className="bg-row">
        <ConfigProvider theme={antdTheme}>
          <ColorPicker
            value={pickerHex}
            onChange={handlePickerChange}
            onChangeComplete={handlePickerComplete}
            disabledAlpha
            showText
            size="middle"
            presets={PRESETS}
            aria-label="取色器"
          />
        </ConfigProvider>
        <input
          id="color-in"
          className="bg-input bg-color-hex"
          value={hex}
          onChange={(e) => handleHexInput(e.target.value)}
          placeholder="#C08A3E"
        />
      </div>

      {!rgb && <div className="bg-err">不是合法的 HEX 颜色（支持 #abc 与 #aabbcc）。</div>}

      {rgb && hsl && (
        <>
          <div
            className="bg-color-swatch"
            style={{ background: rgbToHex(rgb) }}
          />
          <div className="bg-stat-grid bg-color-stats">
            <div className="bg-stat">
              <div className="bg-k">HEX</div>
              <div className="bg-v bg-color-value">
                {rgbToHex(rgb).toUpperCase()}
              </div>
            </div>
            <div className="bg-stat">
              <div className="bg-k">RGB</div>
              <div className="bg-v bg-color-value-md">
                {rgb.r}, {rgb.g}, {rgb.b}
              </div>
            </div>
            <div className="bg-stat">
              <div className="bg-k">HSL</div>
              <div className="bg-v bg-color-value-md">
                {hsl.h}°, {hsl.s}%, {hsl.l}%
              </div>
            </div>
          </div>

          <label className="bg-field-label bg-color-contrast-label">
            对比度（WCAG）
          </label>
          <div className="bg-stat-grid">
            <div className="bg-stat">
              <div className="bg-k">对白色</div>
              <div className="bg-v bg-color-contrast-value">
                {crWhite.toFixed(2)}:1{' '}
                <span className="bg-color-contrast-badge">
                  {crWhite >= 4.5 ? 'AA' : crWhite >= 3 ? 'AA Large' : '不合格'}
                </span>
              </div>
            </div>
            <div className="bg-stat">
              <div className="bg-k">对黑色</div>
              <div className="bg-v bg-color-contrast-value">
                {crBlack.toFixed(2)}:1{' '}
                <span className="bg-color-contrast-badge">
                  {crBlack >= 4.5 ? 'AA' : crBlack >= 3 ? 'AA Large' : '不合格'}
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
