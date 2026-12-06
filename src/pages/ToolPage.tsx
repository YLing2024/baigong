/**
 * 工具页外壳。
 *
 * 职责：返回链接、工具名、英文名与说明。工具本体交给 ToolHost，标题与描述
 * 放在 Suspense 之外，加载时不会闪烁。
 * 边界：不判断工具是否存在；App 只在注册表命中时才渲染本组件。
 */
import { handleRouteClick, toolHref } from '../app/Router';
import { ToolHost } from '../app/ToolHost';
import type { Tool } from '../tools/types';
import '../styles/tool.css';

export function ToolPage({ tool }: { tool: Tool }) {
  return (
    <>
      <div className="bg-detail-head">
        <a
          className="bg-back"
          href={toolHref('')}
          onClick={(event) => handleRouteClick(event, '')}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          全部工具
        </a>
      </div>
      <h1 className="bg-detail-title">{tool.name}</h1>
      <p className="bg-detail-sub">
        {tool.nameEn} · {tool.summary}
      </p>
      <ToolHost tool={tool} />
    </>
  );
}
