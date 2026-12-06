import type { Tool } from './types';

/**
 * 工具注册表。
 *
 * 新增工具：写一个默认导出的组件，放到 ./items/<id>.tsx，再在这里加一条。
 * load 必须是动态 import，这样首屏只加载目录页，不会把全部工具打进主包。
 */
export const TOOLS: Tool[] = [
  {
    id: 'json',
    name: 'JSON 格式化',
    nameEn: 'JSON Formatter',
    summary: '格式化、压缩、校验 JSON，出错时给出准确位置。',
    category: 'dev',
    keywords: ['json', 'format', 'beautify', 'minify', '格式化', '压缩', '校验'],
    glyph: 'J',
    load: () => import('./items/json'),
  },
  {
    id: 'base64',
    name: 'Base64 编解码',
    nameEn: 'Base64',
    summary: '文本与 Base64 互转，完整支持 UTF-8 与多行输入。',
    category: 'encode',
    keywords: ['base64', 'b64', 'encode', 'decode', '编码', '解码'],
    glyph: 'B',
    load: () => import('./items/base64'),
  },
  {
    id: 'url',
    name: 'URL 编解码',
    nameEn: 'URL Encode',
    summary: 'encodeURIComponent / decodeURIComponent，可拆解查询参数。',
    category: 'encode',
    keywords: ['url', 'uri', 'encode', 'decode', 'percent', '编码', '转义', '参数'],
    glyph: 'U',
    load: () => import('./items/url'),
  },
  {
    id: 'hash',
    name: '哈希计算',
    nameEn: 'Hash',
    summary: 'SHA-1 / SHA-256 / SHA-384 / SHA-512，纯本地计算。',
    category: 'dev',
    keywords: ['hash', 'sha', 'sha256', 'md5', 'digest', '摘要', '指纹'],
    glyph: '#',
    load: () => import('./items/hash'),
  },
  {
    id: 'uuid',
    name: 'UUID 生成',
    nameEn: 'UUID',
    summary: '批量生成 UUID v4，可去连字符、大写、加前缀。',
    category: 'dev',
    keywords: ['uuid', 'guid', 'random', 'id', '随机', '唯一'],
    glyph: 'I',
    load: () => import('./items/uuid'),
  },
  {
    id: 'timestamp',
    name: '时间戳转换',
    nameEn: 'Timestamp',
    summary: 'Unix 时间戳与日期互转，支持毫秒与多时区对照。',
    category: 'time',
    keywords: ['timestamp', 'unix', 'epoch', 'time', '日期', '时间', '时区'],
    glyph: 'T',
    load: () => import('./items/timestamp'),
  },
  {
    id: 'color',
    name: '颜色转换',
    nameEn: 'Color',
    summary: 'HEX / RGB / HSL 互转，附对比度检查与色板预览。',
    category: 'image',
    keywords: ['color', 'hex', 'rgb', 'hsl', 'contrast', '颜色', '取色', '对比度'],
    glyph: 'C',
    load: () => import('./items/color'),
  },
  {
    id: 'text',
    name: '文本统计',
    nameEn: 'Text Stats',
    summary: '字数、词数、行数、字节数与阅读时长。',
    category: 'text',
    keywords: ['text', 'count', 'word', 'char', '统计', '字数', '行数'],
    glyph: '文',
    load: () => import('./items/text'),
  },
];

export function findTool(id: string): Tool | undefined {
  return TOOLS.find((t) => t.id === id);
}
