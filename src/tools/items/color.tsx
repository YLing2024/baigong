import { useMemo, useState } from 'react';
import './color.css';

interface RGB {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex: string): RGB | null {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

function rgbToHex({ r, g, b }: RGB): string {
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

/** WCAG 相对亮度与对比度 */
function luminance({ r, g, b }: RGB): number {
  const f = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(a: RGB, b: RGB): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

const WHITE: RGB = { r: 255, g: 255, b: 255 };
const BLACK: RGB = { r: 0, g: 0, b: 0 };

export default function ColorTool() {
  const [hex, setHex] = useState('#C08A3E');

  const rgb = useMemo(() => hexToRgb(hex), [hex]);
  const hsl = rgb ? rgbToHsl(rgb) : null;
  const crWhite = rgb ? contrast(rgb, WHITE) : 0;
  const crBlack = rgb ? contrast(rgb, BLACK) : 0;

  return (
    <div className="bg-panel">
      <label className="bg-field-label" htmlFor="color-in">
        HEX
      </label>
      <div className="bg-row">
        <input
          className="bg-input bg-color-picker"
          id="color-pick"
          type="color"
          value={rgb ? rgbToHex(rgb) : '#000000'}
          onChange={(e) => setHex(e.target.value.toUpperCase())}
          aria-label="取色器"
        />
        <input
          id="color-in"
          className="bg-input bg-color-hex"
          value={hex}
          onChange={(e) => setHex(e.target.value)}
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
