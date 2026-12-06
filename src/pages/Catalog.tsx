/**
 * 目录页。
 *
 * 职责：搜索、分类筛选、工具卡片网格。数据全部来自注册表，本身不加载
 * 任何工具 chunk。
 * 边界：不实现路由；卡片保留原生链接写 `/<id>`，普通左键交给 Router 拦截。
 */
import { useMemo, useState } from 'react';
import { handleRouteClick, toolHref } from '../app/Router';
import { CATEGORIES, TOOLS, toolCount } from '../tools/registry';
import { CATEGORY_LABEL, type ToolCategory } from '../tools/types';
import { FavoriteStar } from '../favorites/FavoriteStar';
import { useFavorites } from '../favorites/FavoritesContext';
import '../styles/catalog.css';

/** 筛选值：'favorites' 是虚拟分类，其余对应工具的真实分类。 */
type Filter = ToolCategory | 'all' | 'favorites';

const FILTERS: Filter[] = ['all', 'favorites', ...CATEGORIES];

export function Catalog() {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<Filter>('all');
  const { ids: favoriteIds } = useFavorites();

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOLS.filter((t) => {
      if (cat === 'favorites' && !favoriteIds.has(t.id)) return false;
      if (cat !== 'all' && cat !== 'favorites' && t.category !== cat) return false;
      if (!q) return true;
      const hay = [t.name, t.nameEn, t.summary, t.id, ...t.keywords]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [query, cat, favoriteIds]);

  return (
    <>
      <section className="bg-hero">
        <h1>
          一百种手艺，<span className="bg-accent">都在浏览器里</span>
        </h1>
        <p>
          格式化、编解码、时间换算、颜色调试…… 所有计算都在你自己的浏览器里完成，
          没有一个字节离开这台设备。没有账号，没有上传，关掉网络也能用。
        </p>
      </section>

      <div className="bg-search-row">
        <label className="bg-search">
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
        <span className="bg-count">
          {list.length} / {toolCount}
        </span>
      </div>

      <div className="bg-chips">
        {FILTERS.map((c) => (
          <button
            key={c}
            className="bg-chip"
            data-active={cat === c}
            onClick={() => setCat(c)}
          >
            {c === 'all' ? '全部' : c === 'favorites' ? '收藏' : CATEGORY_LABEL[c]}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="bg-empty">
          {cat === 'favorites' && !query.trim()
            ? '还没有收藏的工具，点卡片右上角的星标收藏。'
            : '没找到匹配的工具，换个词试试。'}
        </div>
      ) : (
        <div className="bg-grid">
          {list.map((t) => (
            <a
              key={t.id}
              className="bg-card"
              href={toolHref(t.id)}
              onClick={(event) => handleRouteClick(event, t.id)}
            >
              <FavoriteStar toolId={t.id} />
              <span className="bg-card-glyph">{t.glyph}</span>
              <span className="bg-card-body">
                <span className="bg-card-title">
                  {t.name}
                  <small>{t.nameEn}</small>
                </span>
                <p className="bg-card-desc">{t.summary}</p>
              </span>
            </a>
          ))}
        </div>
      )}
    </>
  );
}
