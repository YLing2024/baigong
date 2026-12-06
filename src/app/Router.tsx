/**
 * 路径路由。
 *
 * 职责：把 location.pathname 解析成「工具 id」，订阅浏览器前进/后退，提供
 * 站内导航与旧 hash 链接迁移；不判断工具是否存在，命中与否交给注册表。
 * 边界：静态托管由服务器把未知路径回落到 index.html，本模块不处理 rewrite；
 * 不引入路由库，查询串与锚点都不参与匹配。
 */
import { useEffect, useState } from 'react';

/**
 * 解析路径中的工具 id。
 *
 * 约定：`/json` → `json`，`/` → 空串，尾斜杠与查询串/锚点都容忍
 * （`/json/`、`/json?x=1`、`/json#top` 都返回 `json`）；未知 id 原样返回，
 * 由注册表决定是否命中。空串输入返回空串，避免调用方额外判空。
 */
export function parsePath(pathname: string): string {
  return pathname.split(/[?#]/)[0].replace(/^\/+|\/+$/g, '');
}

/**
 * 解析旧 hash 链接中的工具 id。
 *
 * 只服务于迁移：`#/json`、`#json`、`#/json?x=1` 都返回 `json`，`#/` 与空 hash
 * 返回空串。新代码不应再调用，站内路由统一走 parsePath。
 */
export function parseHash(hash: string): string {
  return hash.replace(/^#\/?/, '').split('?')[0];
}

/**
 * 生成工具页路径，供 `<a href>` 使用。
 *
 * 空 id 表示目录页，返回 `/`；其余返回 `/<id>`。必须是绝对路径，线上挂在
 * 域名根，且静态服务器按路径回落，不能生成相对路径。
 */
export function toolHref(id: string): string {
  return id ? `/${id}` : '/';
}

/**
 * 首帧读取路由。
 *
 * 优先看路径；只有停在根路径时才回退到旧 hash。为什么不在 effect 里迁移后
 * 再读：深链首帧若先按目录页渲染，会闪一下目录再进工具页。这里先给出正确
 * 结果，URL 清理交给挂载后的 migrateLegacyHash。
 */
function readInitialRoute(): string {
  if (typeof window === 'undefined') return '';
  const id = parsePath(window.location.pathname);
  if (id || window.location.pathname !== '/') return id;
  return parseHash(window.location.hash);
}

/**
 * 把旧 hash 链接迁移成路径，并清掉地址栏里的 `#`。
 *
 * 只有根路径上的 hash 参与路由：非根路径的 hash 视为残留，只清理、不改变
 * 当前工具。使用 replaceState 不新增历史条目，用户按返回不会又退回旧地址。
 *
 * @returns 根路径迁移后的工具 id；没有可迁移的 hash 时返回 null。
 */
export function migrateLegacyHash(): string | null {
  if (typeof window === 'undefined') return null;
  const { hash, pathname, search } = window.location;
  if (!hash) return null;

  const isRoot = pathname === '/';
  const id = isRoot ? parseHash(hash) : '';
  const next = `${isRoot ? toolHref(id) : pathname}${search}`;
  window.history.replaceState(null, '', next);
  return isRoot ? id : null;
}

/**
 * 订阅路由并返回当前工具 id。
 *
 * 同时负责首次挂载的旧 hash 迁移：首帧已根据 hash 选好路由，这里只清理 URL；
 * 迁移结果与首帧相同，setRoute 是空操作。浏览器前进/后退由 popstate 驱动。
 */
export function useRoute(): string {
  const [route, setRoute] = useState(readInitialRoute);

  useEffect(() => {
    const migrated = migrateLegacyHash();
    if (migrated !== null) setRoute(migrated);

    const onPopState = () => setRoute(parsePath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  return route;
}

/**
 * 前端导航到指定工具，空 id 表示目录页。
 *
 * pushState 不会触发 popstate，这里主动派发一次，让 useRoute 只用一条更新
 * 路径，站内点击与浏览器前进/后退行为一致。监听方只读取 location，重入
 * 派发是安全的；目标地址与当前完全相同时跳过，避免制造重复历史条目。
 */
export function navigate(id: string): void {
  const href = toolHref(id);
  const { pathname, search, hash } = window.location;
  if (pathname === href && !search && !hash) return;

  window.history.pushState(null, '', href);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

/** 只取点击处理需要的字段，React 合成事件与原生 MouseEvent 都结构兼容。 */
type RouteClickEvent = Pick<
  MouseEvent,
  | 'button'
  | 'metaKey'
  | 'ctrlKey'
  | 'shiftKey'
  | 'altKey'
  | 'defaultPrevented'
  | 'preventDefault'
>;

/**
 * `<a>` 点击的统一入口。
 *
 * 只接管普通左键；meta/ctrl/shift/alt 与中键保留浏览器的新标签页、新窗口
 * 语义，右键菜单也不受影响。卡片内的收藏按钮会先 preventDefault，这里
 * 据此跳过，避免点收藏时顺带跳转。
 */
export function handleRouteClick(event: RouteClickEvent, id: string): void {
  if (event.defaultPrevented) return;
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }

  event.preventDefault();
  navigate(id);
}
