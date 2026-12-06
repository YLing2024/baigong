/**
 * hash 路由。
 *
 * 职责：只把 location.hash 解析成「工具 id」字符串，不判断工具是否存在。
 * 边界：静态托管下不需要服务端 rewrite；未知 id 原样返回，由注册表决定
 * 是否命中。路由变化通过 hashchange 事件驱动，不引入路由库。
 */
import { useEffect, useState } from 'react';

/**
 * 解析 hash 中的工具 id。
 *
 * 约定：`#/json`、`#json`、`#/json?x=1` 都返回 `json`；`#/`、空 hash 返回空串。
 * 查询串只用于未来扩展，当前不参与路由匹配。
 */
export function parseHash(hash: string): string {
  return hash.replace(/^#\/?/, '').split('?')[0];
}

/** 订阅 hashchange，返回当前工具 id。 */
export function useRoute(): string {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));

  useEffect(() => {
    const onHashChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return route;
}
