/**
 * 工具模块预取。
 *
 * 职责：把「动态 import」收敛成一份带缓存的加载器，并在浏览器空闲时预先
 * 拉取全部工具 chunk。ToolHost 的 lazy 也走同一加载器，因此预取完成的工具
 * 在第一次渲染时能同步拿到组件，不会闪 fallback。
 *
 * 不变量：
 * - 同一个 tool.id 同时只有一个在途 Promise，重复调用复用该 Promise。
 * - 单个工具加载失败只清理自己的在途记录，不影响其它工具。
 */
import { TOOLS } from './registry';
import type { Tool, ToolModule } from './types';

/** 已加载完成的模块。命中时可以不经过 Suspense 直接渲染。 */
const loaded = new Map<string, ToolModule>();

/** 正在加载的模块。key 是 tool.id，value 是共享的加载 Promise。 */
const inflight = new Map<string, Promise<ToolModule>>();

/**
 * 加载单个工具模块，并写入缓存。
 *
 * 并发安全：同一 id 的并发调用返回同一个 Promise。
 * 失败时会删除在途记录，允许下一次调用重试。
 */
export function loadToolModule(tool: Tool): Promise<ToolModule> {
  const pending = inflight.get(tool.id);
  if (pending) return pending;

  const promise = tool.load().then(
    (module) => {
      loaded.set(tool.id, module);
      return module;
    },
    (error: unknown) => {
      // 失败后允许重试；调用方负责兜底，不在这里吞掉错误。
      inflight.delete(tool.id);
      throw error;
    },
  );

  inflight.set(tool.id, promise);
  return promise;
}

/** 读取已经加载完成的工具模块；未完成时返回 undefined。 */
export function getLoadedToolModule(id: string): ToolModule | undefined {
  return loaded.get(id);
}

/**
 * 预取一批工具，单个失败不影响其它。
 *
 * 返回的 Promise 永远 resolve，便于测试与调用方确认预取结束。
 */
export function prefetchTools(tools: readonly Tool[]): Promise<void> {
  return Promise.all(
    tools.map((tool) =>
      loadToolModule(tool).catch(() => {
        /* 预取是尽力而为：失败的工具仍然可以在用户点击时重新加载。 */
      }),
    ),
  ).then(() => undefined);
}

type IdleWindow = Window & {
  requestIdleCallback?: (
    callback: () => void,
    options?: { timeout?: number },
  ) => number;
};

/** 浏览器空闲时预取全部工具；不支持 requestIdleCallback 时退回 200ms 定时器。 */
export function prefetchAllTools(tools: readonly Tool[] = TOOLS): void {
  const run = () => {
    void prefetchTools(tools);
  };

  const idleWindow =
    typeof window === 'undefined' ? undefined : (window as IdleWindow);
  if (idleWindow && typeof idleWindow.requestIdleCallback === 'function') {
    // 2000ms 上限保证页面持续繁忙时预取仍会执行，避免永远排不上队。
    idleWindow.requestIdleCallback(run, { timeout: 2000 });
    return;
  }

  // 200ms 给首屏渲染与现有任务留出时间；Safari 旧版本没有 requestIdleCallback。
  setTimeout(run, 200);
}
