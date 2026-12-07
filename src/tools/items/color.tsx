/**
 * 颜色工具：HEX / RGB / HSL 三个分区输入、双向联动、取色与 WCAG 对比度。
 *
 * 取色控件来自 antd ColorPicker —— 这是全站唯一使用 antd 的地方，
 * 依赖只随本工具的动态 chunk 加载，不会进入首屏。
 * 纯换算与解析在 color-math.ts；本文件负责界面状态与联动规则。
 * 单一事实源是 `rgb`；每个分区各自持有草稿字符串，只有该分区整组解析成功才提交，
 * 并只回写另外两个分区的草稿（原因见 `commit` 的注释）。
 */
import { useMemo, useState } from 'react';
import { ColorPicker, ConfigProvider, theme } from 'antd';
import type { ColorPickerProps } from 'antd';
import {
  contrast,
  hexToRgb,
  hslToRgb,
  readHslChannel,
  readRgbChannel,
  rgbToHex,
  rgbToHsl,
} from './color-math';
import type { HSL, RGB } from './color-math';
import './color.css';

// 拆分后原样转出，保证旧的 `import ... from './color'` 不变。
export { contrast, hexToRgb, hslToRgb, parseColor, rgbToHex, rgbToHsl } from './color-math';
export type { HSL, RGB } from './color-math';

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

/** WCAG 对比度的两个基准色。 */
const WHITE: RGB = { r: 255, g: 255, b: 255 };
const BLACK: RGB = { r: 0, g: 0, b: 0 };

/** 初始 RGB 由默认 HEX 推出，避免两处常量各写一份后不同步。 */
function defaultRgb(): RGB {
  const rgb = hexToRgb(DEFAULT_HEX);
  // 常量写错时在模块加载期就失败，而不是让面板静默显示成黑色。
  if (!rgb) throw new Error(`默认颜色 ${DEFAULT_HEX} 不是合法 HEX`);
  return rgb;
}

const DEFAULT_RGB = defaultRgb();

/**
 * 一个分区的三个通道草稿。
 *
 * 必须是字符串：用户可能正敲到一半（空串、`#12`、`32.`），
 * 若直接存数字，受控输入会在每次按键后被规范化，光标与输入节奏都会被破坏。
 */
type Triplet = [string, string, string];

/** 三个通道各自的非法标记，索引与 `Triplet` 对齐；空串不算非法。 */
type ChannelFlags = [boolean, boolean, boolean];

/** 三个分区的非法标记，驱动字段红框与底部提示行。 */
interface InvalidState {
  hex: boolean;
  rgb: ChannelFlags;
  hsl: ChannelFlags;
}

/** 全部合法时共享同一个只读对象；所有写路径都替换整个对象，不原地改。 */
const NO_INVALID: InvalidState = {
  hex: false,
  rgb: [false, false, false],
  hsl: [false, false, false],
};

/**
 * 提交来源。
 *
 * 用来决定哪一组草稿保持原样：正在编辑的分区不回写，只有 'picker' 会覆盖全部三组。
 */
type CommitSource = 'hex' | 'rgb' | 'hsl' | 'picker';

/** 数字框的可见缩写、可访问名称与单位后缀；数组顺序即 DOM 顺序。 */
const RGB_FIELDS = [
  { label: 'R', name: '红', unit: '' },
  { label: 'G', name: '绿', unit: '' },
  { label: 'B', name: '蓝', unit: '' },
] as const;

const HSL_FIELDS = [
  { label: 'H', name: '色相', unit: '°' },
  { label: 'S', name: '饱和度', unit: '%' },
  { label: 'L', name: '明度', unit: '%' },
] as const;

/** 规范 HEX 草稿：大写六位，取色器与分区共用同一写法。 */
function toHexDraft(rgb: RGB): string {
  return rgbToHex(rgb).toUpperCase();
}

/**
 * 规范 HSL 草稿。
 *
 * `rgbToHsl` 会四舍五入到度，接近 0° 的颜色（如 rgb(255, 0, 1)）可能得到 360°；
 * 草稿里出现 360 会被自己的校验判为非法，所以这里归一到 0°。
 */
function toHslDraft(rgb: RGB): HSL {
  const hsl = rgbToHsl(rgb);
  return { h: hsl.h % 360, s: hsl.s, l: hsl.l };
}

/** 整组读取 RGB 草稿：任一通道为空或非法都返回 `null`，提交与否交给调用方判断。 */
function readRgbDraft(cells: Triplet): RGB | null {
  const r = readRgbChannel(cells[0]);
  const g = readRgbChannel(cells[1]);
  const b = readRgbChannel(cells[2]);
  if (r === null || g === null || b === null) return null;
  return { r, g, b };
}

/** 整组读取 HSL 草稿：任一通道为空或非法都返回 `null`。 */
function readHslDraft(cells: Triplet): HSL | null {
  const h = readHslChannel(cells[0], 359);
  const s = readHslChannel(cells[1], 100);
  const l = readHslChannel(cells[2], 100);
  if (h === null || s === null || l === null) return null;
  return { h, s, l };
}

/**
 * 计算一组草稿的非法标记。
 *
 * 空串表示「还没填完」，按规格不报错；只有填了内容却不合法才标红。
 * `read` 接收索引，因为 HSL 的三个通道上限不同。
 */
function draftFlags(
  cells: Triplet,
  read: (text: string, index: number) => number | null,
): ChannelFlags {
  return [
    cells[0].trim() !== '' && read(cells[0], 0) === null,
    cells[1].trim() !== '' && read(cells[1], 1) === null,
    cells[2].trim() !== '' && read(cells[2], 2) === null,
  ];
}

/** 任一分区有非法标记时为 true，控制底部提示行的显隐。 */
function hasInvalid(state: InvalidState): boolean {
  return state.hex || state.rgb.some(Boolean) || state.hsl.some(Boolean);
}

/** ToolHost 注入的上下文；`isDark` 随 `<html data-theme>` 变化。 */
export interface ColorToolProps {
  /** 站点是否为深色主题；缺省按浅色处理，便于单独渲染与测试。 */
  context?: { isDark: boolean };
}

/**
 * 颜色工具面板。
 *
 * 状态分三层：
 * - `rgb` 是单一事实源，只在某个分区整组合法或取色器确认时更新；
 * - 三个分区的草稿各自独立，保证正在编辑的框不会被联动改写；
 * - `invalid` 只标记提交失败的通道，`rgb` 仍保留上一个合法值，
 *   因此其它分区和色块不会因为一次输错而消失。
 *
 * 取色器 `onChange` 仍是草稿态（拖动中只动取色器自身），
 * `onChangeComplete` 才按 HEX 覆盖三个分区并清空非法标记。
 * 面板其余部分是站点原生样式，只有 ColorPicker 外面包了 ConfigProvider，
 * 让 antd 弹出层跟随深浅色，同时不把 antd 变量扩散到统计块。
 */
export default function ColorTool({ context }: ColorToolProps = {}) {
  const isDark = context?.isDark ?? false;

  const [rgb, setRgb] = useState<RGB | null>(DEFAULT_RGB);
  const [hexDraft, setHexDraft] = useState(DEFAULT_HEX);
  const [rgbDraft, setRgbDraft] = useState<Triplet>([
    String(DEFAULT_RGB.r),
    String(DEFAULT_RGB.g),
    String(DEFAULT_RGB.b),
  ]);
  const [hslDraft, setHslDraft] = useState<Triplet>(() => {
    const hsl = toHslDraft(DEFAULT_RGB);
    return [String(hsl.h), String(hsl.s), String(hsl.l)];
  });
  const [invalid, setInvalid] = useState<InvalidState>(NO_INVALID);
  const [pickerHex, setPickerHex] = useState(DEFAULT_HEX);

  /**
   * 主题对象按 isDark 缓存：antd 的 ConfigProvider 以 theme 引用为依赖，
   * 每次渲染新建对象会重复做一遍主题合并。
   */
  const antdTheme = useMemo(
    () => ({ algorithm: isDark ? theme.darkAlgorithm : theme.defaultAlgorithm }),
    [isDark],
  );

  /**
   * 提交一个合法颜色。
   *
   * 只回写 `source` 之外的草稿：正在编辑的分区若被规范化，用户会看到
   * `#12` 突然补成 `#123456`、`32` 变成 `32.0`，光标也会跳位。
   * 其它分区没有人在打字，直接用规范形式覆盖，顺带清掉它们的非法标记。
   */
  const commit = (next: RGB, source: CommitSource) => {
    setRgb(next);
    setPickerHex(toHexDraft(next));
    if (source !== 'hex') setHexDraft(toHexDraft(next));
    if (source !== 'rgb') {
      setRgbDraft([String(next.r), String(next.g), String(next.b)]);
    }
    if (source !== 'hsl') {
      const hsl = toHslDraft(next);
      setHslDraft([String(hsl.h), String(hsl.s), String(hsl.l)]);
    }
    setInvalid(NO_INVALID);
  };

  const handleHexChange = (value: string) => {
    setHexDraft(value);
    const parsed = hexToRgb(value);
    if (parsed) {
      commit(parsed, 'hex');
      return;
    }
    // 空串是「还没填完」，不是错误；其它非法写法只标这一格，不动其它分区。
    setInvalid((prev) => ({ ...prev, hex: value.trim() !== '' }));
  };

  const handleRgbChange = (index: number, value: string) => {
    const next: Triplet = [...rgbDraft];
    next[index] = value;
    setRgbDraft(next);
    setInvalid((prev) => ({
      ...prev,
      rgb: draftFlags(next, (text) => readRgbChannel(text)),
    }));
    const parsed = readRgbDraft(next);
    if (parsed) commit(parsed, 'rgb');
  };

  const handleHslChange = (index: number, value: string) => {
    const next: Triplet = [...hslDraft];
    next[index] = value;
    setHslDraft(next);
    setInvalid((prev) => ({
      ...prev,
      hsl: draftFlags(next, (text, cell) => readHslChannel(text, cell === 0 ? 359 : 100)),
    }));
    const parsed = readHslDraft(next);
    if (parsed) commit(hslToRgb(parsed), 'hsl');
  };

  /** 取色过程中的草稿值：只驱动取色器自身，不动三个分区。 */
  const handlePickerChange: NonNullable<ColorPickerProps['onChange']> = (color) => {
    setPickerHex('#' + color.toHex().toUpperCase());
  };

  /** 松手 / 选中预设后，用 HEX 覆盖全部草稿并清空非法标记。 */
  const handlePickerComplete: NonNullable<ColorPickerProps['onChangeComplete']> = (color) => {
    const hex = '#' + color.toHex().toUpperCase();
    const parsed = hexToRgb(hex);
    if (parsed) commit(parsed, 'picker');
  };

  const crWhite = rgb ? contrast(rgb, WHITE) : 0;
  const crBlack = rgb ? contrast(rgb, BLACK) : 0;

  return (
    <div className="bg-panel">
      <div className="bg-color-section">
        <span className="bg-color-section-label">HEX</span>
        <div className="bg-color-section-body">
          <div
            className={
              'bg-color-field bg-color-field-hex' +
              (invalid.hex ? ' bg-color-field-invalid' : '')
            }
          >
            <input
              id="color-in"
              className="bg-color-num"
              aria-label="HEX"
              value={hexDraft}
              onChange={(e) => handleHexChange(e.target.value)}
              placeholder="#RRGGBB"
              autoComplete="off"
              spellCheck={false}
            />
          </div>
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
        </div>
      </div>

      <div className="bg-color-section">
        <span className="bg-color-section-label">RGB</span>
        <div className="bg-color-channels">
          {RGB_FIELDS.map((field, index) => (
            <div
              key={field.label}
              className={
                'bg-color-field' +
                (invalid.rgb[index] ? ' bg-color-field-invalid' : '')
              }
            >
              <span className="bg-color-field-tag" aria-hidden="true">
                {field.label}
              </span>
              <input
                className="bg-color-num"
                inputMode="numeric"
                aria-label={field.name}
                value={rgbDraft[index]}
                onChange={(e) => handleRgbChange(index, e.target.value)}
                autoComplete="off"
              />
            </div>
          ))}
        </div>
      </div>

      <div className="bg-color-section">
        <span className="bg-color-section-label">HSL</span>
        <div className="bg-color-channels">
          {HSL_FIELDS.map((field, index) => (
            <div
              key={field.label}
              className={
                'bg-color-field' +
                (invalid.hsl[index] ? ' bg-color-field-invalid' : '')
              }
            >
              <span className="bg-color-field-tag" aria-hidden="true">
                {field.label}
              </span>
              <input
                className="bg-color-num"
                inputMode="numeric"
                aria-label={field.name}
                value={hslDraft[index]}
                onChange={(e) => handleHslChange(index, e.target.value)}
                autoComplete="off"
              />
              {field.unit ? (
                <span className="bg-color-unit" aria-hidden="true">
                  {field.unit}
                </span>
              ) : null}
            </div>
          ))}
        </div>
      </div>

      {hasInvalid(invalid) && (
        <div className="bg-err">这一格不是合法颜色值，其它分区仍显示上一个合法颜色</div>
      )}

      {rgb && (
        <>
          <div
            className="bg-color-swatch"
            style={{ background: rgbToHex(rgb) }}
          />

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
