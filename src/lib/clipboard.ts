/**
 * 剪贴板写入。
 *
 * 职责：把「复制一段文本」这件事收敛成一次调用，屏蔽浏览器差异。
 *
 * 为什么要包一层：更强的 API 不一定可用，`navigator.clipboard` 只在安全
 * 上下文（https / localhost）里存在，内网 http 部署或旧浏览器上直接调用
 * 会抛异常。这里统一回退到 `execCommand('copy')`，并且**永不抛错**——复制
 * 失败是常见路径（用户拒绝权限、焦点丢失），不该让工具崩掉。
 */

/**
 * 写入剪贴板。
 *
 * @param text 要复制的文本；空串直接返回 false，避免清空用户剪贴板。
 * @returns 是否成功写入。
 */
export async function copyText(text: string): Promise<boolean> {
  if (!text) return false;

  // 首选异步剪贴板 API：非安全上下文下 clipboard 可能整个不存在。
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // 权限被拒或页面失焦会走到这里，继续尝试回退方案。
    }
  }

  return legacyCopy(text);
}

/**
 * 回退方案：临时 textarea + execCommand。
 *
 * 只在 `copyText` 的异步 API 失败时调用。必须保留用户当前滚动位置与焦点，
 * 否则移动端会跳动。
 */
function legacyCopy(text: string): boolean {
  if (typeof document === 'undefined' || !document.body) return false;

  const active = document.activeElement as HTMLElement | null;
  const scrollX = window.scrollX;
  const scrollY = window.scrollY;

  const area = document.createElement('textarea');
  area.value = text;
  // 放到视口外，避免闪一下；同时不能被 display:none（那样选不中）。
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.top = '-9999px';
  area.style.opacity = '0';
  document.body.appendChild(area);

  let ok = false;
  try {
    area.select();
    area.setSelectionRange(0, text.length);
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  } finally {
    document.body.removeChild(area);
    window.scrollTo(scrollX, scrollY);
    active?.focus?.();
  }
  return ok;
}
