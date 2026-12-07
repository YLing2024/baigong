/**
 * 颜色工具：HEX / RGB / HSL 输入、取色、三格式展示与 WCAG 对比度。
 *
 * 取色控件来自 antd ColorPicker —— 这是全站唯一使用 antd 的地方，
 * 依赖只随本工具的动态 chunk 加载，不会进入首屏。
 * 输入框文本经 `parseColor` 解析成 RGB，统计区与色块全部由该 RGB 派生；
 * 输入文本本身不做规范化，避免用户敲到一半时被改写。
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

/** HSL 颜色：`h` ∈ [0, 360)，`s`/`l` ∈ [0, 100]。 */
export interface HSL {
  h: number;
  s: number;
  l: number;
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

/**
 * 把 HSL 转成 RGB，结果为四舍五入后的 0–255 整数。
 *
 * 前置条件：`h` ∈ [0, 360)，`s`/`l` ∈ [0, 100]；调用方负责校验，
 * 这里不 clamp，越界值会得到没有意义的颜色（parseColor 会先拒绝越界输入）。
 * 公式采用 CSS Color 4 的 hue2rgb 标准写法，`s = 0` 时直接返回灰度，
 * 避免除零和色相在灰色上的不稳定。
 */
export function hslToRgb({ h, s, l }: HSL): RGB {
  const hue = h / 360;
  const sat = s / 100;
  const light = l / 100;
  if (sat === 0) {
    const gray = Math.round(light * 255);
    return { r: gray, g: gray, b: gray };
  }
  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;
  const channel = (t: number) => {
    let value = t;
    if (value < 0) value += 1;
    if (value > 1) value -= 1;
    if (value < 1 / 6) return p + (q - p) * 6 * value;
    if (value < 1 / 2) return q;
    if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6;
    return p;
  };
  return {
    r: Math.round(channel(hue + 1 / 3) * 255),
    g: Math.round(channel(hue) * 255),
    b: Math.round(channel(hue - 1 / 3) * 255),
  };
}

/**
 * 把 RGB 转成整数 HSL，`h` 四舍五入到度、`s`/`l` 到百分比。
 *
 * 与 `hslToRgb` 互为逆变换；灰色（`max === min`）时 `h`/`s` 固定为 0，
 * 因此往返测试对灰色只比较明度。
 */
export function rgbToHsl({ r, g, b }: RGB): HSL {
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

/** 无符号十进制数，供色相与百分比复用；有符号数会在范围校验阶段被拒绝。 */
const NUMBER_RE = /^\d+(?:\.\d+)?$/;
/** RGB 通道：整数或最多一位小数，交给 Math.round 收尾。 */
const RGB_CHANNEL_RE = /^\d+(?:\.\d)?$/;

/** 把逗号或空白分隔的通道拆开；连续的空白/逗号视为一个分隔符。 */
function splitChannels(body: string): string[] {
  return body.split(/[\s,]+/).filter(Boolean);
}

/**
 * 解析 `rgb(...)` 或裸 `r, g, b` 文本。
 *
 * 只接受 3 个无符号通道，每个 0–255 且最多一位小数；越界直接返回 `null`，
 * 不做 clamp——静默改值会让用户以为输入被正确接受了。
 */
function parseRgb(text: string): RGB | null {
  let body = text.trim();
  const lower = body.toLowerCase();
  if (lower.startsWith('rgb')) {
    if (!lower.startsWith('rgb(') || !body.endsWith(')')) return null;
    body = body.slice(4, -1);
  } else if (body.startsWith('(') && body.endsWith(')')) {
    body = body.slice(1, -1);
  }
  const parts = splitChannels(body);
  if (parts.length !== 3) return null;
  const values: number[] = [];
  for (const part of parts) {
    if (!RGB_CHANNEL_RE.test(part)) return null;
    const value = Number(part);
    if (value < 0 || value > 255) return null;
    values.push(Math.round(value));
  }
  return { r: values[0], g: values[1], b: values[2] };
}

/**
 * 解析 `hsl(...)` 或裸 `h, s%, l%` 文本。
 *
 * `h` 可带小数与可选 `°`；`s`/`l` 必须显式带 `%`（`0%` 也写 `%`），
 * 这样「32, 51, 50」不会被误判成 HSL。范围非法（含 `h = 360`）返回 `null`。
 */
function parseHsl(text: string): HSL | null {
  let body = text.trim();
  const lower = body.toLowerCase();
  if (lower.startsWith('hsl')) {
    if (!lower.startsWith('hsl(') || !body.endsWith(')')) return null;
    body = body.slice(4, -1);
  } else if (body.startsWith('(') && body.endsWith(')')) {
    body = body.slice(1, -1);
  }
  const parts = splitChannels(body);
  if (parts.length !== 3) return null;

  const hPart = parts[0].replace(/°$/, '');
  if (!NUMBER_RE.test(hPart)) return null;
  if (!parts[1].endsWith('%') || !parts[2].endsWith('%')) return null;
  const sPart = parts[1].slice(0, -1);
  const lPart = parts[2].slice(0, -1);
  if (!NUMBER_RE.test(sPart) || !NUMBER_RE.test(lPart)) return null;

  const h = Number(hPart);
  const s = Number(sPart);
  const l = Number(lPart);
  if (h < 0 || h >= 360 || s < 0 || s > 100 || l < 0 || l > 100) return null;
  return { h, s, l };
}

/**
 * 自动识别 HEX / RGB / HSL 并返回 RGB，失败返回 `null`。
 *
 * 歧义判定顺序（决定「32, 51, 50」这类输入的含义）：
 * 1. `#` 开头一定是 HEX，交给 `hexToRgb`；
 * 2. `rgb(` / `hsl(` 前缀优先，按前缀解析；
 * 3. 文本里出现 `%` 或 `°` 时按 HSL（这两个符号只属于 HSL 写法）；
 * 4. 恰好三个裸数字且都在 0–255 时按 RGB（例如 `192, 138, 62`）；
 * 5. 以上都不匹配再试 HEX（裸 `abc` / `aabbcc`）；
 * 6. 全部失败返回 `null`。
 *
 * 越界值如 `rgb(300, 0, 0)`、`hsl(0, 120%, 50%)` 返回 `null` 而不是 clamp。
 */
export function parseColor(text: string): RGB | null {
  const raw = text.trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();

  if (raw.startsWith('#')) return hexToRgb(raw);
  if (lower.startsWith('rgb')) return parseRgb(raw);
  if (lower.startsWith('hsl')) {
    const hsl = parseHsl(raw);
    return hsl ? hslToRgb(hsl) : null;
  }
  if (raw.includes('%') || raw.includes('°')) {
    const hsl = parseHsl(raw);
    return hsl ? hslToRgb(hsl) : null;
  }

  const parts = splitChannels(raw);
  if (parts.length === 3 && parts.every((part) => RGB_CHANNEL_RE.test(part))) {
    return parseRgb(raw);
  }

  return hexToRgb(raw);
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
 * `text` 是提交态（用户输入或取色器回写的颜色文本，驱动统计与输入框），
 * `pickerHex` 是取色器草稿态：拖动过程中只更新草稿，松手/确认后才回写 `text`，
 * 避免输入框被刷成半成品值。取色器始终只接受 HEX，因此草稿统一存大写 HEX。
 *
 * 面板其余部分是站点原生样式，只有 ColorPicker 外面包了 ConfigProvider，
 * 让 antd 弹出层跟随深浅色，同时不把 antd 变量扩散到统计块。
 */
export default function ColorTool({ context }: ColorToolProps = {}) {
  const [text, setText] = useState(DEFAULT_HEX);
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

  const rgb = useMemo(() => parseColor(text), [text]);
  const hsl = rgb ? rgbToHsl(rgb) : null;
  const crWhite = rgb ? contrast(rgb, WHITE) : 0;
  const crBlack = rgb ? contrast(rgb, BLACK) : 0;

  /**
   * 手输任意支持格式时同步取色器草稿；非法值保留上一次合法颜色。
   * 输入文本原样保留（不回写规范化值），否则 `rgb(19` 这类半成品会被打断。
   */
  const handleTextInput = (value: string) => {
    setText(value);
    const parsed = parseColor(value);
    if (parsed) setPickerHex(rgbToHex(parsed).toUpperCase());
  };

  /** 取色过程中的草稿值：只驱动取色器自身，不动统计区。 */
  const handlePickerChange: NonNullable<ColorPickerProps['onChange']> = (color) => {
    setPickerHex('#' + color.toHex().toUpperCase());
  };

  /**
   * 松手 / 选中预设后才提交到 `text`。
   *
   * 草稿态已由 onChange 同步到同一值（antd 对预设点击也会先发 onChange），
   * 这里不重复写 pickerHex，避免一次操作触发两轮 setState。
   */
  const handlePickerComplete: NonNullable<ColorPickerProps['onChangeComplete']> = (color) => {
    setText('#' + color.toHex().toUpperCase());
  };

  return (
    <div className="bg-panel">
      <label className="bg-field-label" htmlFor="color-in">
        颜色值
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
          value={text}
          onChange={(e) => handleTextInput(e.target.value)}
          placeholder="#C08A3E · 192, 138, 62 · 32°, 51%, 50%"
        />
      </div>

      {!rgb && (
        <>
          <div className="bg-err">无法识别这个颜色值（支持 HEX、RGB、HSL）。</div>
          <div className="bg-color-hint">
            HEX #C08A3E · RGB 192, 138, 62 · HSL 32°, 51%, 50%
          </div>
        </>
      )}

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
