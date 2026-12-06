import { useState } from 'react';

/** UTF-8 安全的 Base64 编解码（atob/btoa 只处理 Latin-1）。 */
function encode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary);
}

function decode(b64: string): string {
  const binary = atob(b64.replace(/\s+/g, ''));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export default function Base64Tool() {
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');

  function run(mode: 'enc' | 'dec') {
    setError('');
    try {
      setOutput(mode === 'enc' ? encode(input) : decode(input));
    } catch {
      setOutput('');
      setError(mode === 'dec' ? '不是合法的 Base64 字符串。' : '编码失败。');
    }
  }

  return (
    <div className="panel">
      <label className="field-label" htmlFor="b64-in">
        输入
      </label>
      <textarea
        id="b64-in"
        className="textarea"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        spellCheck={false}
        placeholder="文本或 Base64"
      />
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn btn-primary" onClick={() => run('enc')}>
          编码 →
        </button>
        <button className="btn" onClick={() => run('dec')}>
          ← 解码
        </button>
        <button
          className="btn"
          onClick={async () => output && navigator.clipboard.writeText(output)}
        >
          复制结果
        </button>
        <button
          className="btn"
          onClick={() => {
            setInput('');
            setOutput('');
            setError('');
          }}
        >
          清空
        </button>
      </div>
      {error && <div className="err">{error}</div>}
      {output && (
        <>
          <label className="field-label" htmlFor="b64-out" style={{ marginTop: 18 }}>
            结果
          </label>
          <textarea id="b64-out" className="textarea" value={output} readOnly spellCheck={false} />
        </>
      )}
    </div>
  );
}
