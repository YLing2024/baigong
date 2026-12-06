/**
 * 收藏状态。
 *
 * 职责：与后端 `/api/favorites` 同步收藏清单，向界面暴露只读集合与切换方法。
 *
 * 设计取舍：
 * - 收藏存放在服务端（跟着账号走，换设备也在），因此这里不做 localStorage 落地。
 * - 首屏先渲染空集合，拉到数据后填充；这个窗口很短，且星标晚一点亮不影响使用。
 * - 切换是乐观更新：先改本地，再发请求，失败则回滚并提示，避免用户点了没反应。
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

const ENDPOINT = '/api/favorites';

interface FavoritesValue {
  /** 已收藏的工具 id 集合。 */
  ids: ReadonlySet<string>;
  /** 是否已完成首轮加载。 */
  ready: boolean;
  /** 切换收藏状态；返回切换后的状态便于调用方判断。 */
  toggle: (toolId: string) => Promise<boolean>;
}

const FavoritesContext = createContext<FavoritesValue | null>(null);

/** 把响应解析成 id 集合；结构不合法时按空集合处理，不抛错。 */
function parseList(body: unknown): Set<string> {
  const row = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
  const list = Array.isArray(row.favorites) ? row.favorites : [];
  const out = new Set<string>();
  for (const item of list) {
    if (typeof item === 'object' && item !== null && typeof (item as { tool_id?: unknown }).tool_id === 'string') {
      out.add((item as { tool_id: string }).tool_id);
    }
  }
  return out;
}

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<ReadonlySet<string>>(() => new Set());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const response = await fetch(ENDPOINT, { headers: { Accept: 'application/json' } });
        if (!response.ok) return;
        const next = parseList(await response.json());
        if (alive) setIds(next);
      } catch {
        // 拉不到就当作没有收藏，界面照常可用。
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const toggle = useCallback(
    async (toolId: string): Promise<boolean> => {
      const wasFavorited = ids.has(toolId);
      const next = new Set(ids);
      if (wasFavorited) next.delete(toolId);
      else next.add(toolId);
      setIds(next);

      try {
        const response = wasFavorited
          ? await fetch(`${ENDPOINT}?tool_id=${encodeURIComponent(toolId)}`, { method: 'DELETE' })
          : await fetch(ENDPOINT, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ tool_id: toolId }),
            });
        if (!response.ok) throw new Error(String(response.status));
        return !wasFavorited;
      } catch {
        // 失败回滚，保持界面与服务端一致。
        setIds(ids);
        return wasFavorited;
      }
    },
    [ids],
  );

  const value = useMemo<FavoritesValue>(() => ({ ids, ready, toggle }), [ids, ready, toggle]);
  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

/** 读取收藏状态；必须在 FavoritesProvider 内使用。 */
export function useFavorites(): FavoritesValue {
  const value = useContext(FavoritesContext);
  if (!value) throw new Error('useFavorites 必须在 FavoritesProvider 内使用');
  return value;
}
