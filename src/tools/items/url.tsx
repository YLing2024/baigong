import { useMemo, useState } from 'react';
import './url.css';

export default function UrlTool() {
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');

  const params = useMemo(() => {
    try {
      const u = new URL(input);
      return [...u.searchParams.entries()];
    } catch {
      return [];
    }
  }, [input]);

  function run(mode: 'enc' | 'dec') {
    setError('');
    try {
      setOutput(
        mode === 'enc' ? encodeURIComponent(input) : decodeURIComponent(input),
      );
    } catch {
      setOutput('');
      setError('解码失败：含有非法的百分号转义。');
    }
  }

  return (
    <div className="bg-panel">
      <label className="bg-field-label" htmlFor="url-in">
        输入
      </label>
      <textarea
        id="url-in"
        className="bg-textarea bg-url-input"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        spellCheck={false}
        placeholder="https://example.com/path?q=百工"
      />
      <div className="bg-row bg-url-actions">
        <button className="bg-btn bg-btn-primary" onClick={() => run('enc')}>
          encodeURIComponent
        </button>
        <button className="bg-btn" onClick={() => run('dec')}>
          decodeURIComponent
        </button>
        <button
          className="bg-btn"
          onClick={async () => output && navigator.clipboard.writeText(output)}
        >
          复制结果
        </button>
      </div>
      {error && <div className="bg-err">{error}</div>}
      {output && (
        <>
          <label className="bg-field-label bg-url-output-label" htmlFor="url-out">
            结果
          </label>
          <textarea
            id="url-out"
            className="bg-textarea bg-url-output"
            value={output}
            readOnly
            spellCheck={false}
          />
        </>
      )}
      {params.length > 0 && (
        <>
          <label className="bg-field-label bg-url-params-label">
            查询参数 · {params.length} 个
          </label>
          <div className="bg-stat-grid">
            {params.map(([k, v], i) => (
              <div className="bg-stat" key={`${k}-${i}`}>
                <div className="bg-k">{k}</div>
                <div className="bg-v bg-url-param-value">
                  {v || '—'}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
