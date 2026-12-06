/**
 * 收藏星标。
 *
 * 职责：一个按钮，显示工具当前的收藏状态并负责切换。
 * 边界：不关心数据怎么存取，全部交给 FavoritesContext。
 *
 * 交互细节：卡片本身是 <a>，星标必须在点击时阻止事件冒泡，
 * 否则点收藏会顺带跳进工具页。
 */
import type { MouseEvent } from 'react';
import { useFavorites } from '../favorites/FavoritesContext';

export function FavoriteStar({ toolId }: { toolId: string }) {
  const { ids, toggle } = useFavorites();
  const active = ids.has(toolId);

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    // 卡片是链接，必须拦住，不然点星标会跳到工具页。
    event.preventDefault();
    event.stopPropagation();
    void toggle(toolId);
  }

  return (
    <button
      type="button"
      className="bg-star"
      data-active={active}
      onClick={handleClick}
      aria-label={active ? '取消收藏' : '收藏'}
      aria-pressed={active}
      title={active ? '取消收藏' : '收藏'}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 3.6l2.6 5.3 5.9.86-4.25 4.14 1 5.87L12 17l-5.25 2.77 1-5.87L3.5 9.76l5.9-.86L12 3.6z"
          fill={active ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
