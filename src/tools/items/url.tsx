import { useMemo, useState } from 'react';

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
    <div className="panel">
      <label className="field-label" htmlFor="url-in">
        输入
      </label>
      <textarea
        id="url-in"
        className="textarea"
        style={{ minHeight: 120 }}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        spellCheck={false}
        placeholder="https://example.com/path?q=百工"
      />
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn btn-primary" onClick={() => run('enc')}>
          encodeURIComponent
        </button>
        <button className="btn" onClick={() => run('dec')}>
          decodeURIComponent
        </button>
        <button
          className="btn"
          onClick={async () => output && navigator.clipboard.writeText(output)}
        >
          复制结果
        </button>
      </div>
      {error && <div className="err">{error}</div>}
      {output && (
        <>
          <label className="field-label" htmlFor="url-out" style={{ marginTop: 18 }}>
            结果
          </label>
          <textarea
            id="url-out"
            className="textarea"
            style={{ minHeight: 90 }}
            value={output}
            readOnly
            spellCheck={false}
          />
        </>
      )}
      {params.length > 0 && (
        <>
          <label className="field-label" style={{ marginTop: 18 }}>
            查询参数 · {params.length} 个
          </label>
          <div className="stat-grid">
            {params.map(([k, v], i) => (
              <div className="stat" key={`${k}-${i}`}>
                <div className="k">{k}</div>
                <div className="v" style={{ fontSize: 14, wordBreak: 'break-all' }}>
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
