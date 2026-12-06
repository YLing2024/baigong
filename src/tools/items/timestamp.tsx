import { useState } from 'react';

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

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

export default function TimestampTool() {
  const [ts, setTs] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [err, setErr] = useState('');

  const [now] = useState(() => Date.now());
  const parsed = ts ? toDate(ts) : null;
  const local = parsed ? fmt(parsed.date) : '';
  const iso = parsed ? parsed.date.toISOString() : '';
  const rel = parsed ? Math.round((parsed.ms - now) / 1000) : 0;

  function fromDate() {
    setErr('');
    const d = new Date(dateStr.trim().replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) {
      setErr('日期格式不对，试试 2026-11-16 14:30:00');
      return;
    }
    setTs(String(Math.floor(d.getTime() / 1000)));
  }

  return (
    <div className="panel">
      <div className="row" style={{ marginBottom: 16 }}>
        <div className="stat">
          <div className="k">当前时间戳（秒）</div>
          <div className="v">{Math.floor(now / 1000)}</div>
        </div>
        <div className="stat">
          <div className="k">当前时间戳（毫秒）</div>
          <div className="v">{now}</div>
        </div>
        <div className="stat">
          <div className="k">本地时间</div>
          <div className="v" style={{ fontSize: 15 }}>
            {fmt(new Date(now))}
          </div>
        </div>
      </div>

      <label className="field-label" htmlFor="ts-in">
        时间戳（秒或毫秒，自动识别）
      </label>
      <input
        id="ts-in"
        className="input"
        value={ts}
        onChange={(e) => setTs(e.target.value)}
        placeholder="1794554090"
        inputMode="numeric"
      />

      {parsed && (
        <div className="stat-grid" style={{ marginTop: 16 }}>
          <div className="stat">
            <div className="k">本地时间</div>
            <div className="v" style={{ fontSize: 15 }}>
              {local}
            </div>
          </div>
          <div className="stat">
            <div className="k">ISO 8601 (UTC)</div>
            <div className="v" style={{ fontSize: 12.5, wordBreak: 'break-all' }}>
              {iso}
            </div>
          </div>
          <div className="stat">
            <div className="k">距现在</div>
            <div className="v" style={{ fontSize: 15 }}>
              {rel === 0 ? '此刻' : rel > 0 ? `+${rel}s 后` : `${-rel}s 前`}
            </div>
          </div>
        </div>
      )}

      <div style={{ marginTop: 24, paddingTop: 20, borderTop: '1px solid var(--line)' }}>
        <label className="field-label" htmlFor="ts-date">
          日期 → 时间戳
        </label>
        <div className="row">
          <input
            id="ts-date"
            className="input"
            style={{ flex: 1, minWidth: 200 }}
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            placeholder="2026-11-16 14:30:00"
          />
          <button className="btn btn-primary" onClick={fromDate}>
            转换
          </button>
        </div>
        {err && <div className="err">{err}</div>}
      </div>
    </div>
  );
}
