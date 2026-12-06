// @vitest-environment jsdom
/**
 * 收藏状态的测试。
 *
 * 重点覆盖「乐观更新与失败回滚」：这是唯一会让界面与服务端不一致的地方。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { FavoritesProvider, useFavorites } from './FavoritesContext';

function wrapper({ children }: { children: ReactNode }) {
  return createElement(FavoritesProvider, null, children);
}

/** 渲染 useFavorites，并等首轮加载结束。 */
async function renderFavorites() {
  const view = renderHook(() => useFavorites(), { wrapper });
  await waitFor(() => expect(view.result.current.ready).toBe(true));
  return view;
}

describe('收藏状态', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('首轮加载解析出收藏 id 集合', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ favorites: [{ tool_id: 'json' }, { tool_id: 'hash' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    const { result } = await renderFavorites();
    expect([...result.current.ids].sort()).toEqual(['hash', 'json']);
  });

  it('响应结构不合法时按空集合处理，不抛错', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ nope: 1 }), { status: 200 })),
    );

    const { result } = await renderFavorites();
    expect(result.current.ids.size).toBe(0);
  });

  it('拉取失败也不影响使用', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    const { result } = await renderFavorites();
    expect(result.current.ready).toBe(true);
    expect(result.current.ids.size).toBe(0);
  });

  it('收藏成功时本地集合立即更新', async () => {
    const fetchMock = vi
      .fn()
      // 首次加载
      .mockResolvedValueOnce(new Response(JSON.stringify({ favorites: [] }), { status: 200 }))
      // PUT
      .mockResolvedValueOnce(new Response(JSON.stringify({ tool_id: 'json', favorited: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const { result } = await renderFavorites();
    await act(async () => {
      await result.current.toggle('json');
    });

    expect(result.current.ids.has('json')).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith('/api/favorites', expect.objectContaining({ method: 'PUT' }));
  });

  it('取消收藏走 DELETE 并从集合移除', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ favorites: [{ tool_id: 'json' }] }), { status: 200 }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ tool_id: 'json', favorited: false }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const { result } = await renderFavorites();
    await act(async () => {
      await result.current.toggle('json');
    });

    expect(result.current.ids.has('json')).toBe(false);
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/favorites?tool_id=json',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('请求失败时回滚，界面不留下假状态', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ favorites: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response('', { status: 500 }));
    vi.stubGlobal('fetch', fetchMock);

    const { result } = await renderFavorites();
    await act(async () => {
      const now = await result.current.toggle('json');
      // 返回值反映的是「实际生效的状态」，失败后应回到未收藏。
      expect(now).toBe(false);
    });

    expect(result.current.ids.has('json')).toBe(false);
  });
});
