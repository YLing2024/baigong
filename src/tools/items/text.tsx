import { useMemo, useState } from 'react';
import './text.css';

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
    <div className="bg-panel">
      <label className="bg-field-label" htmlFor="text-in">
        输入
      </label>
      <textarea
        id="text-in"
        className="bg-textarea"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="粘贴或输入文本，统计实时更新"
      />
      <div className="bg-stat-grid bg-text-stats">
        <div className="bg-stat">
          <div className="bg-k">字符数</div>
          <div className="bg-v">{stats.chars}</div>
        </div>
        <div className="bg-stat">
          <div className="bg-k">不含空格</div>
          <div className="bg-v">{stats.noSpace}</div>
        </div>
        <div className="bg-stat">
          <div className="bg-k">中文字数</div>
          <div className="bg-v">{stats.cjk}</div>
        </div>
        <div className="bg-stat">
          <div className="bg-k">英文词数</div>
          <div className="bg-v">{stats.words}</div>
        </div>
        <div className="bg-stat">
          <div className="bg-k">行数</div>
          <div className="bg-v">{stats.lines}</div>
        </div>
        <div className="bg-stat">
          <div className="bg-k">UTF-8 字节</div>
          <div className="bg-v">{stats.bytes}</div>
        </div>
        <div className="bg-stat">
          <div className="bg-k">预计阅读</div>
          <div className="bg-v">{stats.readMinutes} 分钟</div>
        </div>
      </div>
    </div>
  );
}
