import { useState } from 'react';
import './hash.css';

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
    <div className="bg-panel">
      <label className="bg-field-label" htmlFor="hash-in">
        输入（UTF-8）
      </label>
      <textarea
        id="hash-in"
        className="bg-textarea"
        value={input}
        onChange={(e) => {
          setInput(e.target.value);
          if (Object.keys(results).length) setResults({});
        }}
        spellCheck={false}
        placeholder="要计算摘要的文本"
      />
      <div className="bg-row bg-hash-actions">
        <button className="bg-btn bg-btn-primary" onClick={run}>
          计算
        </button>
        <button
          className="bg-btn"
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
          <label className="bg-field-label bg-hash-output-label">
            结果
          </label>
          {ALGOS.map((a) => (
            <div key={a} className="bg-hash-result">
              <div className="bg-k bg-hash-algo">
                {a}
              </div>
              <div className="bg-hash-digest">
                {results[a]}
              </div>
            </div>
          ))}
        </>
      )}
      <p className="bg-ok-hint">摘要用浏览器原生 crypto.subtle 计算，不经过网络。</p>
    </div>
  );
}
