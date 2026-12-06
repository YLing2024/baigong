/**
 * 工具挂载层。
 *
 * 职责：为每个工具维护稳定的 lazy 组件，优先读取预取缓存，未命中时用
 * Suspense 兜底骨架。这里不关心工具页标题、返回链接等外壳。
 *
 * 边界：lazy 组件按 id 只创建一次，避免每次渲染生成新组件导致状态重置。
 */
import { createElement, lazy, Suspense, useEffect, useState } from 'react';
import { getLoadedToolModule, loadToolModule } from '../tools/prefetch';
import type { Tool } from '../tools/types';

const LAZY = new Map<string, ReturnType<typeof lazy>>();

function getLazy(tool: Tool) {
  let component = LAZY.get(tool.id);
  if (!component) {
    component = lazy(() => loadToolModule(tool));
    LAZY.set(tool.id, component);
  }
  return component;
}

/**
 * 渲染工具本体；预取完成时直接同步渲染，不经过 fallback。
 *
 * 传入的 `context` 会一并给到工具组件——现有工具不声明参数，多余 props
 * 对它们没有任何影响；需要区分主题的工具可以按需取用。
 */
export function ToolHost({ tool }: { tool: Tool }) {
  const isDark = useIsDark();
  const context = { isDark };

  const ready = getLoadedToolModule(tool.id);
  if (ready) return createElement(ready.default, { context });

  const View = getLazy(tool);
  return (
    <Suspense fallback={<ToolSkeleton />}>
      {createElement(View, { context })}
    </Suspense>
  );
}

/** 跟随 <html data-theme> 判断当前是否深色，主题切换时同步更新。 */
function useIsDark(): boolean {
  const read = () =>
    typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark';
  const [isDark, setIsDark] = useState(read);

  useEffect(() => {
    const el = document.documentElement;
    const observer = new MutationObserver(() => setIsDark(read()));
    observer.observe(el, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  return isDark;
}

/** 与工具面板结构相近的骨架，加载期间保留页面标题与描述不闪。 */
function ToolSkeleton() {
  return (
    <div className="bg-panel bg-skeleton" aria-busy="true" aria-label="工具加载中">
      <span className="bg-sk-bar bg-sk-label" aria-hidden="true" />
      <span className="bg-sk-bar bg-sk-block" aria-hidden="true" />
      <div className="bg-sk-row" aria-hidden="true">
        <span className="bg-sk-bar bg-sk-btn" />
        <span className="bg-sk-bar bg-sk-btn" />
        <span className="bg-sk-bar bg-sk-btn" />
      </div>
      <span className="bg-sk-bar bg-sk-block bg-sk-short" aria-hidden="true" />
    </div>
  );
}
