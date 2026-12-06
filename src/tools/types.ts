/**
 * 工具类型定义与注册辅助。
 *
 * 职责：约束工具元数据、动态模块形状与组件 props，并提供 defineTool 做
 * 编译期校验。这里不包含任何具体工具实现。
 * 边界：运行期校验（id 唯一、summary 长度）放在 registry.ts，避免类型文件
 * 依赖注册表。
 */
import type { ComponentType } from 'react';

export type ToolCategory = 'text' | 'encode' | 'time' | 'web' | 'image' | 'dev';

/**
 * 工具运行上下文。
 *
 * 工具本身不该关心宿主怎么渲染，但有些工具需要知道「现在是深色还是浅色」
 * （例如 canvas 绘图、色板预览）。宿主通过 props 注入，工具按需取用，
 * 不取用就完全无感——这样以后加这类工具不必改宿主。
 */
export interface ToolContext {
  /** 当前是否深色主题 */
  isDark: boolean;
}

/** 工具组件接收的 props。全部可选，现有工具可以完全不声明参数。 */
export interface ToolProps {
  context?: ToolContext;
}

/** 动态 import 的模块形状；load 的返回值必须满足它。 */
export interface ToolModule {
  default: ComponentType<ToolProps>;
}

export interface Tool {
  /** URL 片段，也是注册表里的唯一键 */
  id: string;
  /** 中文名 */
  name: string;
  /** 英文名，用于副标题与搜索 */
  nameEn: string;
  /** 一句话说明，不超过 40 字 */
  summary: string;
  category: ToolCategory;
  /** 搜索关键词（拼音首字母、别名、常见叫法） */
  keywords: string[];
  /** 单字图标里的字，取名字里最有辨识度的一个 */
  glyph: string;
  /** 懒加载组件 */
  load: () => Promise<ToolModule>;
  /** 可选版本号，用于标记工具实现迭代 */
  version?: string;
  /** 标记为废弃；目录仍展示，方便用户迁移 */
  deprecated?: boolean;
}

/**
 * 注册一个工具定义。
 *
 * 用 const 类型参数保留 id / category 的字面量，id 为 Tool 的必填字段，
 * 漏写或写错类型会在注册表处直接报错。运行期不会做任何转换。
 */
export function defineTool<const T extends Tool>(tool: T): T {
  return tool;
}

export const CATEGORY_LABEL: Record<ToolCategory, string> = {
  text: '文本',
  encode: '编码',
  time: '时间',
  web: '网络',
  image: '图像',
  dev: '开发',
};
