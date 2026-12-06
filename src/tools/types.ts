import type { ComponentType } from 'react';

export type ToolCategory = 'text' | 'encode' | 'time' | 'web' | 'image' | 'dev';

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
}

/** 工具组件接收的 props。当前工具都无 props，保留扩展位。 */
export type ToolProps = Record<never, never>;

/** 动态 import 的模块形状；load 的返回值必须满足它。 */
export interface ToolModule {
  default: ComponentType<ToolProps>;
}

export const CATEGORY_LABEL: Record<ToolCategory, string> = {
  text: '文本',
  encode: '编码',
  time: '时间',
  web: '网络',
  image: '图像',
  dev: '开发',
};
