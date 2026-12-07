/**
 * 工具注册表。
 *
 * 职责：集中登记所有工具元数据，导出一致的查询与分类列表；开发期对 id、
 * glyph、summary 做断言，尽早暴露注册错误。
 * 边界：注册表不渲染 UI，也不主动预取；预取逻辑在 prefetch.ts。
 *
 * 新增工具：写 src/tools/items/<id>.tsx（默认导出组件）和同名 .css，
 * 再用 defineTool 在这里加一条，load 必须是动态 import。
 */
import { defineTool, type Tool, type ToolCategory } from './types';

export const TOOLS = [
  defineTool({
    id: 'json',
    name: 'JSON 格式化',
    nameEn: 'JSON Formatter',
    summary: '格式化、压缩、校验 JSON，支持语法高亮与节点折叠。',
    category: 'dev',
    keywords: [
      'json',
      'format',
      'beautify',
      'minify',
      'highlight',
      'fold',
      'tree',
      '格式化',
      '压缩',
      '校验',
      '高亮',
      '折叠',
    ],
    glyph: 'J',
    load: () => import('./items/json'),
  }),
  defineTool({
    id: 'base64',
    name: 'Base64 编解码',
    nameEn: 'Base64',
    summary: '文本与 Base64 互转，完整支持 UTF-8 与多行输入。',
    category: 'encode',
    keywords: ['base64', 'b64', 'encode', 'decode', '编码', '解码'],
    glyph: 'B',
    load: () => import('./items/base64'),
  }),
  defineTool({
    id: 'url',
    name: 'URL 编解码',
    nameEn: 'URL Encode',
    summary: 'URL 百分号编解码，附查询参数拆解与还原。',
    category: 'encode',
    keywords: ['url', 'uri', 'encode', 'decode', 'percent', '编码', '转义', '参数'],
    glyph: 'U',
    load: () => import('./items/url'),
  }),
  defineTool({
    id: 'hash',
    name: '哈希计算',
    nameEn: 'Hash',
    summary: 'SHA-1、SHA-256、SHA-384、SHA-512，纯本地摘要计算。',
    category: 'dev',
    keywords: ['hash', 'sha', 'sha256', 'md5', 'digest', '摘要', '指纹'],
    glyph: '#',
    load: () => import('./items/hash'),
  }),
  defineTool({
    id: 'uuid',
    name: 'UUID 生成',
    nameEn: 'UUID',
    summary: '批量生成 UUID v1/v3/v4/v5/v6/v7，支持命名空间。',
    category: 'dev',
    keywords: ['uuid', 'guid', 'random', 'id', 'v1', 'v3', 'v4', 'v5', 'v6', 'v7', '命名空间', '随机', '唯一'],
    glyph: 'I',
    load: () => import('./items/uuid'),
  }),
  defineTool({
    id: 'timestamp',
    name: '时间戳转换',
    nameEn: 'Timestamp',
    summary: 'Unix 时间戳与日期互转，支持毫秒与多时区对照。',
    category: 'time',
    keywords: ['timestamp', 'unix', 'epoch', 'time', '日期', '时间', '时区'],
    glyph: 'T',
    load: () => import('./items/timestamp'),
  }),
  defineTool({
    id: 'color',
    name: '颜色转换',
    nameEn: 'Color',
    summary: 'HEX / RGB / HSL 三分区联动输入，附取色与对比度检查。',
    category: 'image',
    keywords: ['color', 'hex', 'rgb', 'hsl', 'contrast', '颜色', '取色', '对比度'],
    glyph: 'C',
    load: () => import('./items/color'),
  }),
  defineTool({
    id: 'text',
    name: '文本统计',
    nameEn: 'Text Stats',
    summary: '字数、词数、行数、字节数与阅读时长。',
    category: 'text',
    keywords: ['text', 'count', 'word', 'char', '统计', '字数', '行数'],
    glyph: '文',
    load: () => import('./items/text'),
  }),
] satisfies readonly Tool[];

/** 工具总数，避免目录页等调用方直接数数组。 */
export const toolCount = TOOLS.length;

/**
 * 筛选分类的固定顺序。
 *
 * 即使某个分类暂时没有工具也保留入口，避免工具增减时筛选条跳动；
 * 列表本身无重复，满足「去重后的有序列表」。
 */
const CATEGORY_ORDER: readonly ToolCategory[] = [
  'text',
  'encode',
  'time',
  'web',
  'image',
  'dev',
];

/** 目录页可用的分类，按固定顺序排列。 */
export const CATEGORIES: readonly ToolCategory[] = CATEGORY_ORDER;

/** 按 id 查找工具；未命中返回 undefined。 */
export function findTool(id: string): Tool | undefined {
  return TOOLS.find((tool) => tool.id === id);
}

/** 开发期注册表自检：只跑一次，生产构建中会被摇掉。 */
function assertRegistry(tools: readonly Tool[]): void {
  const ids = new Set<string>();
  for (const tool of tools) {
    if (ids.has(tool.id)) {
      throw new Error(`[baigong] 工具 id 重复：${tool.id}`);
    }
    ids.add(tool.id);

    if (!tool.glyph.trim()) {
      throw new Error(`[baigong] 工具 ${tool.id} 的 glyph 不能为空`);
    }

    const summaryLength = [...tool.summary].length;
    if (summaryLength > 40) {
      throw new Error(
        `[baigong] 工具 ${tool.id} 的 summary 超过 40 字（${summaryLength}）`,
      );
    }
  }
}

if (import.meta.env.DEV) {
  assertRegistry(TOOLS);
}
