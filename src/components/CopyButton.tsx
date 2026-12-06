/**
 * 复制按钮。
 *
 * 职责：把「点一下复制 + 给个反馈」做成唯一实现，供所有工具复用。
 *
 * 为什么放在这里而不是每个工具各写一遍：复制是平台能力，不是某个工具的
 * 业务逻辑。各写一份的结果是反馈不一致、失败无提示、回退方案缺失——
 * 改一处就要改八处。
 */
import { useEffect, useRef, useState } from 'react';
import { copyText } from '../lib/clipboard';

export interface CopyButtonProps {
  /** 要复制的文本；为空时按钮禁用。 */
  text: string;
  /** 按钮文案，默认「复制结果」。 */
  label?: string;
  /** 复制成功后的文案，默认「已复制」。 */
  copiedLabel?: string;
  /** 额外类名，用于工具做局部微调。 */
  className?: string;
  /** 禁用态（例如工具还没产出结果）。 */
  disabled?: boolean;
}

/**
 * 复制按钮：成功后短暂显示「已复制」，1.5 秒后恢复。
 *
 * 反馈通过按钮自身的文案切换实现，不需要外部状态；`aria-live` 让读屏
 * 用户也能感知复制结果。
 */
export function CopyButton({
  text,
  label = '复制结果',
  copiedLabel = '已复制',
  className,
  disabled,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 卸载时清掉定时器，避免在已卸载组件上 setState。
  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  // 文本变化时立刻复位，避免显示上一次的「已复制」。
  useEffect(() => {
    setCopied(false);
    if (timer.current) clearTimeout(timer.current);
  }, [text]);

  async function handleClick() {
    const ok = await copyText(text);
    if (!ok) return;
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  }

  const isDisabled = disabled ?? !text;

  return (
    <button
      type="button"
      className={className ? `bg-btn ${className}` : 'bg-btn'}
      onClick={handleClick}
      disabled={isDisabled}
      aria-live="polite"
      data-copied={copied}
    >
      {copied ? copiedLabel : label}
    </button>
  );
}
