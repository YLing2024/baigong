import { useMemo, useState } from 'react';

export default function TextTool() {
  const [text, setText] = useState('');

  const stats = useMemo(() => {
    const chars = [...text].length;
    const noSpace = [...text.replace(/\s/g, '')].length;
    const lines = text ? text.split('\n').length : 0;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    // 中文字符单独统计，日文假名也算进来
    const cjk = (text.match(/[\u4e00-\u9fff\u3040-\u30ff]/g) || []).length;
    const bytes = new TextEncoder().encode(text).length;
    const readMinutes = Math.max(1, Math.ceil(cjk / 400 + words / 220));
    return { chars, noSpace, lines, words, cjk, bytes, readMinutes };
  }, [text]);

  return (
    <div className="panel">
      <label className="field-label" htmlFor="text-in">
        输入
      </label>
      <textarea
        id="text-in"
        className="textarea"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="粘贴或输入文本，统计实时更新"
      />
      <div className="stat-grid" style={{ marginTop: 16 }}>
        <div className="stat">
          <div className="k">字符数</div>
          <div className="v">{stats.chars}</div>
        </div>
        <div className="stat">
          <div className="k">不含空格</div>
          <div className="v">{stats.noSpace}</div>
        </div>
        <div className="stat">
          <div className="k">中文字数</div>
          <div className="v">{stats.cjk}</div>
        </div>
        <div className="stat">
          <div className="k">英文词数</div>
          <div className="v">{stats.words}</div>
        </div>
        <div className="stat">
          <div className="k">行数</div>
          <div className="v">{stats.lines}</div>
        </div>
        <div className="stat">
          <div className="k">UTF-8 字节</div>
          <div className="v">{stats.bytes}</div>
        </div>
        <div className="stat">
          <div className="k">预计阅读</div>
          <div className="v">{stats.readMinutes} 分钟</div>
        </div>
      </div>
    </div>
  );
}
