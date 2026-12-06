/**
 * JSON 语法高亮用的轻量词法切分。
 *
 * 职责：把一段合法的 JSON 文本切成带类别的 token，供渲染层着色；
 * 不做语法校验，也不构建树。
 * 边界：只识别 JSON 的五种值、对象键与结构标点；无法识别的字符归为
 * plain，保证文本不丢字。
 *
 * 为什么不用 highlight.js 一类库：本工具只需要 JSON 一种语法，依赖体积
 * 与安全面都不划算；这里约一百行即可覆盖字符串转义与键值区分。
 */

/** token 类别；key 与 string 都是字符串，靠后随冒号区分。 */
export type JsonTokenKind =
  | 'key'
  | 'string'
  | 'number'
  | 'boolean'
  | 'null'
  | 'punct'
  | 'space'
  | 'plain';

/** 切分结果。text 是原文片段，渲染时直接输出，不做二次转义。 */
export interface JsonToken {
  /** 用于选择着色样式 */
  kind: JsonTokenKind;
  /** 原文片段，包含引号与转义符 */
  text: string;
}

/** 字符串之外的空白；合并成单个 token 可减少 DOM 节点数量。 */
const WHITESPACE = new Set([' ', '\t', '\n', '\r']);

/** JSON 结构标点；与值内部的字符无关，字符串整体已被先一步消费。 */
const PUNCTUATION = new Set(['{', '}', '[', ']', ':', ',']);

/**
 * 数字只按 JSON 语法匹配，不把 `01`、`.` 之类的非法片段吞掉。
 * 输入来自 JSON.stringify，正常情况下不会出现非法数字。
 */
const NUMBER_PATTERN = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/;

/** 跳过空白后看下一个非空字符，用来判断字符串是键还是值。 */
function nextNonWhitespace(source: string, from: number): string {
  let index = from;
  while (index < source.length && WHITESPACE.has(source[index])) index += 1;
  return source[index] ?? '';
}

/**
 * 把 JSON 文本切分为 token 序列。
 *
 * 前置条件：source 应是 JSON.stringify 的产物；非法输入不会抛错。
 * 复杂度 O(n)，每个字符最多被检查两次；字符串内部的 `{`、`:` 不会被
 * 误判为结构标点。
 */
export function tokenizeJson(source: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  let index = 0;

  while (index < source.length) {
    const char = source[index];

    // 字符串整体扫描：遇到转义符就跳过下一个字符，确保 \" 不会提前收尾。
    if (char === '"') {
      const start = index;
      index += 1;
      while (index < source.length) {
        const current = source[index];
        if (current === '\\') {
          index += 2;
          continue;
        }
        index += 1;
        if (current === '"') break;
      }
      const text = source.slice(start, index);
      // 值字符串后面跟逗号或右括号，键字符串后面才是冒号。
      const kind: JsonTokenKind =
        nextNonWhitespace(source, index) === ':' ? 'key' : 'string';
      tokens.push({ kind, text });
      continue;
    }

    if (WHITESPACE.has(char)) {
      const start = index;
      while (index < source.length && WHITESPACE.has(source[index])) index += 1;
      tokens.push({ kind: 'space', text: source.slice(start, index) });
      continue;
    }

    if (PUNCTUATION.has(char)) {
      tokens.push({ kind: 'punct', text: char });
      index += 1;
      continue;
    }

    if (char === '-' || (char >= '0' && char <= '9')) {
      const match = NUMBER_PATTERN.exec(source.slice(index));
      if (match) {
        tokens.push({ kind: 'number', text: match[0] });
        index += match[0].length;
        continue;
      }
    }

    if (source.startsWith('true', index)) {
      tokens.push({ kind: 'boolean', text: 'true' });
      index += 4;
      continue;
    }

    if (source.startsWith('false', index)) {
      tokens.push({ kind: 'boolean', text: 'false' });
      index += 5;
      continue;
    }

    if (source.startsWith('null', index)) {
      tokens.push({ kind: 'null', text: 'null' });
      index += 4;
      continue;
    }

    // 折叠摘要是 "\u2026"、"\u9879" 这类中文/符号，交给 plain 着色；
    // 一次只吃一个字符，避免任何输入导致死循环。
    tokens.push({ kind: 'plain', text: char });
    index += 1;
  }

  return tokens;
}
