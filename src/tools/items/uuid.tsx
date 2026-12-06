import { useState } from 'react';

function v4(): string {
  // crypto.randomUUID 在安全上下文里可用，退化时手写一份
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export default function UuidTool() {
  const [count, setCount] = useState(5);
  const [upper, setUpper] = useState(false);
  const [hyphen, setHyphen] = useState(true);
  const [prefix, setPrefix] = useState('');
  const [list, setList] = useState<string[]>([]);

  function run(n = count) {
    const out: string[] = [];
    for (let i = 0; i < n; i += 1) {
      let id = v4();
      if (!hyphen) id = id.replace(/-/g, '');
      if (upper) id = id.toUpperCase();
      out.push(prefix + id);
    }
    setList(out);
  }

  return (
    <div className="panel">
      <div className="row">
        <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="field-label" style={{ margin: 0 }}>
            数量
          </span>
          <input
            className="input"
            style={{ width: 90 }}
            type="number"
            min={1}
            max={1000}
            value={count}
            onChange={(e) => setCount(Math.max(1, Math.min(1000, Number(e.target.value) || 1)))}
          />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="field-label" style={{ margin: 0 }}>
            前缀
          </span>
          <input
            className="input"
            style={{ width: 130 }}
            value={prefix}
            onChange={(e) => setPrefix(e.target.value)}
            placeholder="user_"
          />
        </label>
      </div>
      <div className="row">
        <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13.5 }}>
          <input type="checkbox" checked={hyphen} onChange={(e) => setHyphen(e.target.checked)} />
          保留连字符
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13.5 }}>
          <input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} />
          全大写
        </label>
      </div>
      <div className="row" style={{ marginTop: 14 }}>
        <button className="btn btn-primary" onClick={() => run()}>
          生成
        </button>
        <button
          className="btn"
          onClick={async () => list.length && navigator.clipboard.writeText(list.join('\n'))}
        >
          复制全部
        </button>
        <button className="btn" onClick={() => setList([])}>
          清空
        </button>
      </div>
      {list.length > 0 && (
        <>
          <label className="field-label" style={{ marginTop: 18 }}>
            结果 · {list.length} 个
          </label>
          <textarea
            className="textarea"
            value={list.join('\n')}
            readOnly
            spellCheck={false}
            style={{ minHeight: 160 }}
          />
        </>
      )}
    </div>
  );
}
