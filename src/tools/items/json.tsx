import { useState } from 'react';

export default function JsonTool() {
  const [input, setInput] = useState('{"name":"百工","tools":8,"local":true}');
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');

  function run(mode: 'pretty' | 'minify') {
    setError('');
    setOutput('');
    if (!input.trim()) return;
    try {
      const parsed = JSON.parse(input);
      setOutput(JSON.stringify(parsed, null, mode === 'pretty' ? 2 : 0));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // 从 "at position 42" 里取出偏移量，换算成行列更好定位
      const m = /position (\d+)/.exec(msg);
      if (m) {
        const pos = Number(m[1]);
        const before = input.slice(0, pos);
        const line = before.split('\n').length;
        const col = pos - before.lastIndexOf('\n');
        setError(`第 ${line} 行第 ${col} 列：${msg}`);
      } else {
        setError(msg);
      }
    }
  }

  async function copy() {
    if (!output) return;
    await navigator.clipboard.writeText(output);
  }

  return (
    <div className="panel">
      <label className="field-label" htmlFor="json-in">
        输入
      </label>
      <textarea
        id="json-in"
        className="textarea"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        spellCheck={false}
        placeholder="粘贴 JSON"
      />
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn btn-primary" onClick={() => run('pretty')}>
          格式化
        </button>
        <button className="btn" onClick={() => run('minify')}>
          压缩
        </button>
        <button className="btn" onClick={copy}>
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
          <label className="field-label" htmlFor="json-out" style={{ marginTop: 18 }}>
            结果 · {output.length} 字符
          </label>
          <textarea id="json-out" className="textarea" value={output} readOnly spellCheck={false} />
        </>
      )}
    </div>
  );
}
