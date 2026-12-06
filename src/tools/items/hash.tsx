import { useState } from 'react';

const ALGOS = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'] as const;
type Algo = (typeof ALGOS)[number];

async function digest(algo: Algo, text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const buf = await crypto.subtle.digest(algo, data);
  return [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export default function HashTool() {
  const [input, setInput] = useState('');
  const [results, setResults] = useState<Record<string, string>>({});

  async function run() {
    const next: Record<string, string> = {};
    for (const a of ALGOS) {
      next[a] = input ? await digest(a, input) : '';
    }
    setResults(next);
  }

  return (
    <div className="panel">
      <label className="field-label" htmlFor="hash-in">
        输入（UTF-8）
      </label>
      <textarea
        id="hash-in"
        className="textarea"
        value={input}
        onChange={(e) => {
          setInput(e.target.value);
          if (Object.keys(results).length) setResults({});
        }}
        spellCheck={false}
        placeholder="要计算摘要的文本"
      />
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn btn-primary" onClick={run}>
          计算
        </button>
        <button
          className="btn"
          onClick={() => {
            setInput('');
            setResults({});
          }}
        >
          清空
        </button>
      </div>
      {Object.keys(results).length > 0 && input && (
        <>
          <label className="field-label" style={{ marginTop: 18 }}>
            结果
          </label>
          {ALGOS.map((a) => (
            <div key={a} style={{ marginBottom: 12 }}>
              <div className="k" style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
                {a}
              </div>
              <div
                style={{
                  fontFamily: 'ui-monospace, monospace',
                  fontSize: 13,
                  wordBreak: 'break-all',
                  marginTop: 4,
                }}
              >
                {results[a]}
              </div>
            </div>
          ))}
        </>
      )}
      <p className="ok-hint">摘要用浏览器原生 crypto.subtle 计算，不经过网络。</p>
    </div>
  );
}
