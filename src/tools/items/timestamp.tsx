/**
 * 时间戳工具。
 *
 * 职责：展示当前时间戳、把用户输入的时间戳还原成本地/ISO 时间，以及把
 * 日期时间选择器选中的本地时刻换算成秒/毫秒时间戳。
 * 边界：只做展示与换算，时间计算集中在导出的 `toTimestamp` 里，便于单测。
 * 各输入框互相独立：时间戳输入框只影响「时间戳 → 时间」，选择器只影响
 * 「日期 → 时间戳」，清空任一选择器不会动到另一区块。
 */
import { useState } from 'react';
import { CopyButton } from '../../components/CopyButton';
import './timestamp.css';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** 展示用本地时间：`YYYY-MM-DD HH:mm:ss`。 */
function fmt(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** 自动判断 10 位（秒）还是 13 位（毫秒）。 */
function toDate(raw: string): { date: Date; ms: number } | null {
  const s = raw.trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  const ms = s.length <= 10 ? n * 1000 : n;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return null;
  return { date: d, ms };
}

/** `<input type="date">` 需要的本地日期值：`YYYY-MM-DD`。 */
function dateInputValue(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** `<input type="time" step="1">` 需要的本地时间值：`HH:mm:ss`。 */
function timeInputValue(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/**
 * 把日期与时间字符串换算成时间戳。
 *
 * 两个参数都按**本地时区**解释：用户在选择器里看到几点，就按本机时区算几点。
 *
 * @param date 本地日期，格式 `YYYY-MM-DD`；空串或非法值返回 null。
 * @param time 本地时间，格式 `HH:mm:ss` 或 `HH:mm`（省略秒时按 0 秒）；
 *   空串、越界值（如 `24:00:00`）或其它格式返回 null。
 * @returns 秒级（向下取整）与毫秒级时间戳；无法解析时为 null。
 */
export function toTimestamp(
  date: string,
  time: string,
): { sec: number; ms: number } | null {
  const dateMatch = DATE_RE.exec(date);
  const timeMatch = TIME_RE.exec(time);
  if (!dateMatch || !timeMatch) return null;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  // `HH:mm` 不带秒时按 0 秒处理，与原生控件的 step=1 语义一致。
  const second = timeMatch[3] === undefined ? 0 : Number(timeMatch[3]);

  // 先构造 2000 年的时刻再改年份：`new Date(26, …)` 会被当成 1926 年，
  // 这样写可以保住 0–99 年不被 JS 的两位年份规则改写。
  const d = new Date(2000, month - 1, day, hour, minute, second, 0);
  d.setFullYear(year);

  // Date 会把 2 月 30 日静默顺延成 3 月 2 日；回读每一项才能把越界值挡掉，
  // 否则用户会拿到一个「看起来正常」的错误时间戳。
  if (
    d.getFullYear() !== year ||
    d.getMonth() !== month - 1 ||
    d.getDate() !== day ||
    d.getHours() !== hour ||
    d.getMinutes() !== minute ||
    d.getSeconds() !== second
  ) {
    return null;
  }

  const ms = d.getTime();
  // 秒级时间戳按需求向下取整：即使将来允许毫秒输入，10 位语义也不带小数。
  return { sec: Math.floor(ms / 1000), ms };
}

/**
 * 时间戳工具页面。
 *
 * 用原生 `<input type="date">` / `<input type="time">` 而不是自由文本框：
 * 浏览器自带日历与时间滚轮，移动端不用切数字键盘，也不会出现「格式错一位」
 * 这种本可避免的错误；因此组件里不再需要错误状态。
 */
export default function TimestampTool() {
  const [ts, setTs] = useState('');
  // 日期与时间放在同一个 state 里：初始值来自同一次 `new Date()`，避免两次
  // 取时间跨过秒/日边界时出现日期与时间不属于同一时刻。
  const [picked, setPicked] = useState(() => {
    const now = new Date();
    return { date: dateInputValue(now), time: timeInputValue(now) };
  });

  const [now] = useState(() => Date.now());
  const parsed = ts ? toDate(ts) : null;
  const local = parsed ? fmt(parsed.date) : '';
  const iso = parsed ? parsed.date.toISOString() : '';
  const rel = parsed ? Math.round((parsed.ms - now) / 1000) : 0;

  const converted = toTimestamp(picked.date, picked.time);

  return (
    <div className="bg-panel">
      <div className="bg-row bg-ts-now">
        <div className="bg-stat">
          <div className="bg-k">当前时间戳（秒）</div>
          <div className="bg-v">{Math.floor(now / 1000)}</div>
        </div>
        <div className="bg-stat">
          <div className="bg-k">当前时间戳（毫秒）</div>
          <div className="bg-v">{now}</div>
        </div>
        <div className="bg-stat">
          <div className="bg-k">本地时间</div>
          <div className="bg-v bg-ts-value-sm">
            {fmt(new Date(now))}
          </div>
        </div>
      </div>

      <label className="bg-field-label" htmlFor="ts-in">
        时间戳（秒或毫秒，自动识别）
      </label>
      <input
        id="ts-in"
        className="bg-input"
        value={ts}
        onChange={(e) => setTs(e.target.value)}
        placeholder="1794554090"
        inputMode="numeric"
      />

      {parsed && (
        <div className="bg-stat-grid bg-ts-parsed">
          <div className="bg-stat">
            <div className="bg-k">本地时间</div>
            <div className="bg-v bg-ts-value-sm">
              {local}
            </div>
          </div>
          <div className="bg-stat">
            <div className="bg-k">ISO 8601 (UTC)</div>
            <div className="bg-v bg-ts-iso">
              {iso}
            </div>
          </div>
          <div className="bg-stat">
            <div className="bg-k">距现在</div>
            <div className="bg-v bg-ts-value-sm">
              {rel === 0 ? '此刻' : rel > 0 ? `+${rel}s 后` : `${-rel}s 前`}
            </div>
          </div>
        </div>
      )}

      <div className="bg-ts-date-section">
        <div className="bg-field-label">日期 → 时间戳</div>
        <div className="bg-row bg-ts-date-row">
          <div className="bg-ts-field">
            <label className="bg-field-label" htmlFor="ts-date">
              日期
            </label>
            <input
              id="ts-date"
              type="date"
              className="bg-input bg-ts-input"
              value={picked.date}
              onChange={(e) =>
                setPicked((prev) => ({ ...prev, date: e.target.value }))
              }
            />
          </div>
          <div className="bg-ts-field">
            <label className="bg-field-label" htmlFor="ts-time">
              时间
            </label>
            <input
              id="ts-time"
              type="time"
              step="1"
              className="bg-input bg-ts-input"
              value={picked.time}
              onChange={(e) =>
                setPicked((prev) => ({ ...prev, time: e.target.value }))
              }
            />
          </div>
        </div>

        {/* 任一侧为空或非法时 converted 为 null，整块隐藏：选择器不存在「格式
            不对」的中间态，展示错误只会制造噪音。 */}
        {converted && (
          <div className="bg-stat-grid bg-ts-date-out">
            <div className="bg-stat">
              <div className="bg-k">时间戳（秒）</div>
              <div className="bg-v bg-ts-value-sm">{converted.sec}</div>
              <CopyButton
                text={String(converted.sec)}
                label="复制秒级"
                className="bg-ts-copy"
              />
            </div>
            <div className="bg-stat">
              <div className="bg-k">时间戳（毫秒）</div>
              <div className="bg-v bg-ts-value-sm">{converted.ms}</div>
              <CopyButton
                text={String(converted.ms)}
                label="复制毫秒级"
                className="bg-ts-copy"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
