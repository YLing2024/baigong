import { createElement, lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { TOOLS, findTool } from './tools/registry';
import { CATEGORY_LABEL, type Tool, type ToolCategory } from './tools/types';
import { getLoadedToolModule, loadToolModule } from './tools/prefetch';
import { Logo } from './components/Logo';
import { Footer } from './components/Footer';
import { ThemeToggle } from './components/ThemeToggle';
import './styles.css';

/**
 * 每个工具的 lazy 包装只创建一次。放在 render 里会每次渲染生成新组件，
 * 导致切换工具时状态被重置（react/static-components 也会报）。
 */
const LAZY = new Map<string, ReturnType<typeof lazy>>();

function getLazy(tool: Tool) {
  let c = LAZY.get(tool.id);
  if (!c) {
    // 走统一的缓存加载器：预取完成的模块在这里会立刻 resolve。
    c = lazy(() => loadToolModule(tool));
    LAZY.set(tool.id, c);
  }
  return c;
}

const CATEGORIES: (ToolCategory | 'all')[] = [
  'all',
  'text',
  'encode',
  'time',
  'web',
  'image',
  'dev',
];

/** 用 hash 路由，静态托管不需要服务端 rewrite。 */
function useRoute(): string {
  const read = () => window.location.hash.replace(/^#\/?/, '').split('?')[0];
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onHash = () => setRoute(read());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return route;
}

export default function App() {
  const route = useRoute();
  const tool = route ? findTool(route) : undefined;

  useEffect(() => {
    document.title = tool ? `${tool.name} · 百工` : '百工 · 工具集合';
  }, [tool]);

  return (
    <div className="shell">
      <header className="topbar">
        <a className="brand" href="#/">
          <Logo />
          <span className="brand-text">
            <span className="brand-cn">百工</span>
            <span className="brand-en">BAIGONG</span>
          </span>
        </a>
        <div className="topbar-spacer" />
        <ThemeToggle />
      </header>

      {tool ? <ToolPage id={tool.id} /> : <Catalog />}

      <Footer />
    </div>
  );
}

/* ---------------- 工具页 ---------------- */

function ToolPage({ id }: { id: string }) {
  const tool = findTool(id);
  const View = tool ? getLazy(tool) : null;
  const ready = tool ? getLoadedToolModule(tool.id) : undefined;

  if (!tool || !View) {
    return <div className="empty">没有这个工具。返回目录看看？</div>;
  }

  return (
    <>
      <div className="detail-head">
        <a className="back" href="#/">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          全部工具
        </a>
      </div>
      <h1 className="detail-title">{tool.name}</h1>
      <p className="detail-sub">
        {tool.nameEn} · {tool.summary}
      </p>
      {ready ? (
        createElement(ready.default)
      ) : (
        <Suspense fallback={<ToolSkeleton />}>
          {createElement(View)}
        </Suspense>
      )}
    </>
  );
}

/** 与工具面板结构相近的骨架，避免加载期间整块内容变成一行文字。 */
function ToolSkeleton() {
  return (
    <div className="panel skeleton" aria-busy="true" aria-label="工具加载中">
      <span className="sk-bar sk-label" aria-hidden="true" />
      <span className="sk-bar sk-block" aria-hidden="true" />
      <div className="sk-row" aria-hidden="true">
        <span className="sk-bar sk-btn" />
        <span className="sk-bar sk-btn" />
        <span className="sk-bar sk-btn" />
      </div>
      <span className="sk-bar sk-block sk-short" aria-hidden="true" />
    </div>
  );
}

/* ---------------- 目录页 ---------------- */

function Catalog() {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<ToolCategory | 'all'>('all');

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOLS.filter((t) => {
      if (cat !== 'all' && t.category !== cat) return false;
      if (!q) return true;
      const hay = [t.name, t.nameEn, t.summary, t.id, ...t.keywords]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [query, cat]);

  return (
    <>
      <section className="hero">
        <h1>
          一百种手艺，<span className="accent">都在浏览器里</span>
        </h1>
        <p>
          格式化、编解码、时间换算、颜色调试…… 所有计算都在你自己的浏览器里完成，
          没有一个字节离开这台设备。没有账号，没有上传，关掉网络也能用。
        </p>
      </section>

      <div className="search-row">
        <label className="search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
            <path d="M16.5 16.5L21 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索工具，比如 json / 时间戳 / 颜色"
            aria-label="搜索工具"
          />
        </label>
        <span className="count">
          {list.length} / {TOOLS.length}
        </span>
      </div>

      <div className="chips">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            className="chip"
            data-active={cat === c}
            onClick={() => setCat(c)}
          >
            {c === 'all' ? '全部' : CATEGORY_LABEL[c]}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="empty">没找到匹配的工具，换个词试试。</div>
      ) : (
        <div className="grid">
          {list.map((t) => (
            <a key={t.id} className="card" href={`#/${t.id}`}>
              <span className="card-glyph">{t.glyph}</span>
              <span className="card-body">
                <span className="card-title">
                  {t.name}
                  <small>{t.nameEn}</small>
                </span>
                <p className="card-desc">{t.summary}</p>
              </span>
            </a>
          ))}
        </div>
      )}
    </>
  );
}
