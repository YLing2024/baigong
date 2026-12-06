// @vitest-environment jsdom
/**
 * 路由测试。
 *
 * 纯函数部分覆盖 parsePath、旧 hash 兼容与 toolHref；事件部分用 jsdom 的
 * history 验证站内导航、popstate（浏览器前进/后退）与 `#/json` 初始地址迁移。
 * 未知 id 仍原样返回，是否命中工具由注册表判定。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  handleRouteClick,
  migrateLegacyHash,
  navigate,
  parseHash,
  parsePath,
  toolHref,
  useRoute,
} from './Router';

beforeEach(() => {
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('parsePath', () => {
  it('解析普通工具路径', () => {
    expect(parsePath('/json')).toBe('json');
  });

  it('兼容尾斜杠', () => {
    expect(parsePath('/json/')).toBe('json');
  });

  it('忽略查询串与锚点', () => {
    expect(parsePath('/json?x=1')).toBe('json');
    expect(parsePath('/json#top')).toBe('json');
  });

  it('目录路径返回空串', () => {
    expect(parsePath('/')).toBe('');
  });

  it('空串返回空串', () => {
    expect(parsePath('')).toBe('');
  });

  it('未知 id 原样返回', () => {
    expect(parsePath('/not-a-tool')).toBe('not-a-tool');
  });
});

describe('parseHash（仅旧链接兼容）', () => {
  it('解析普通工具路径', () => {
    expect(parseHash('#/json')).toBe('json');
  });

  it('忽略查询串', () => {
    expect(parseHash('#/json?x=1')).toBe('json');
  });

  it('目录路径返回空串', () => {
    expect(parseHash('#/')).toBe('');
  });

  it('空 hash 返回空串', () => {
    expect(parseHash('')).toBe('');
  });

  it('未知 id 原样返回', () => {
    expect(parseHash('#/not-a-tool')).toBe('not-a-tool');
  });

  it('兼容省略斜杠的写法', () => {
    expect(parseHash('#json')).toBe('json');
  });
});

describe('toolHref', () => {
  it('目录页指向根路径', () => {
    expect(toolHref('')).toBe('/');
  });

  it('工具页指向绝对路径', () => {
    expect(toolHref('json')).toBe('/json');
  });
});

describe('useRoute', () => {
  it('站内导航写入路径并更新路由', () => {
    const { result } = renderHook(() => useRoute());
    expect(result.current).toBe('');

    act(() => navigate('json'));

    expect(window.location.pathname).toBe('/json');
    expect(result.current).toBe('json');
  });

  it('popstate（浏览器前进/后退）后更新路由', () => {
    const { result } = renderHook(() => useRoute());

    act(() => {
      window.history.pushState(null, '', '/base64');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(result.current).toBe('base64');
  });

  it('未知路径渲染目录页所需的空路由判断', () => {
    window.history.replaceState(null, '', '/not-a-tool');
    const { result } = renderHook(() => useRoute());

    // id 原样返回；App 查不到工具时回落到目录页。
    expect(result.current).toBe('not-a-tool');
  });

  it('带 #/json 的初始地址迁移到 /json 并清掉 hash', () => {
    window.history.replaceState(null, '', '/#/json');
    const { result } = renderHook(() => useRoute());

    expect(result.current).toBe('json');
    expect(window.location.pathname).toBe('/json');
    expect(window.location.hash).toBe('');
  });

  it('带 #json 的旧地址同样迁移', () => {
    window.history.replaceState(null, '', '/#json');
    const { result } = renderHook(() => useRoute());

    expect(result.current).toBe('json');
    expect(window.location.pathname).toBe('/json');
  });

  it('旧的 #/ 目录链接迁移到根路径', () => {
    window.history.replaceState(null, '', '/#/');
    const { result } = renderHook(() => useRoute());

    expect(result.current).toBe('');
    expect(window.location.pathname).toBe('/');
    expect(window.location.hash).toBe('');
  });
});

describe('migrateLegacyHash', () => {
  it('根路径上的 hash 迁移后返回工具 id', () => {
    window.history.replaceState(null, '', '/#/json');
    expect(migrateLegacyHash()).toBe('json');
    expect(window.location.pathname).toBe('/json');
  });

  it('非根路径只清 hash，不改变当前工具', () => {
    window.history.replaceState(null, '', '/json#/base64');
    expect(migrateLegacyHash()).toBeNull();
    expect(window.location.pathname).toBe('/json');
    expect(window.location.hash).toBe('');
  });

  it('没有 hash 时不动地址', () => {
    window.history.replaceState(null, '', '/json');
    expect(migrateLegacyHash()).toBeNull();
    expect(window.location.pathname).toBe('/json');
  });
});

describe('handleRouteClick', () => {
  function clickEvent(overrides: Partial<MouseEvent> = {}) {
    return {
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      defaultPrevented: false,
      preventDefault: vi.fn(),
      ...overrides,
    };
  }

  it('普通左键拦截默认跳转并走 pushState', () => {
    const event = clickEvent();
    handleRouteClick(event, 'json');

    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe('/json');
  });

  it.each([
    ['meta', { metaKey: true }],
    ['ctrl', { ctrlKey: true }],
    ['shift', { shiftKey: true }],
    ['alt', { altKey: true }],
    ['中键', { button: 1 }],
  ])('%s 点击交给浏览器处理', (_name, overrides) => {
    const event = clickEvent(overrides as Partial<MouseEvent>);
    handleRouteClick(event, 'json');

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/');
  });

  it('已被内部按钮处理的点击不再导航', () => {
    const event = clickEvent({ defaultPrevented: true });
    handleRouteClick(event, 'json');

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/');
  });
});
