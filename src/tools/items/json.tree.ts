/**
 * JSON 树构建、路径生成与展示行生成。
 *
 * 职责：把 JSON.parse 的结果转成带路径的树，再按折叠状态展开为逐行的
 * 展示模型；UI 只负责把行渲染成 DOM。
 * 边界：不解析文本、不负责着色、不决定阈值；折叠状态由调用方持有，
 * 这里只提供「按路径过滤失效状态」的纯函数。
 *
 * 不变量：同一父节点下的路径唯一；数组用 [n]、对象用 .key 或 ["key"]，
 * 保证键名里含点或方括号时也不会与兄弟路径相撞。
 */

/** 根节点路径；与浏览器控制台、JSONPath 的习惯一致。 */
export const ROOT_PATH = '$';

/** 对象键路径分隔符；数组下标另有方括号写法。 */
const PATH_SEPARATOR = '.';

/** 缩进宽度；格式化与展示行共用，避免两边各写一个 2 导致错位。 */
export const JSON_INDENT_WIDTH = 2;

/** 折叠摘要里的省略号；用单个字符，避免 SSR 与客户端编码差异。 */
const ELLIPSIS = '\u2026';

/** 展开态容器结尾行的 id 后缀，避免与同路径的头部行重复。 */
const CLOSE_LINE_SUFFIX = '#close';

/** 合法标识符键用点号；其余键走 ["..."]，与 JSONPath 写法一致。 */
const IDENTIFIER_KEY = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** 值可能是对象、数组或标量；kind 决定渲染与计数方式。 */
export type JsonTreeKind =
  | 'object'
  | 'array'
  | 'string'
  | 'number'
  | 'boolean'
  | 'null';

/**
 * 树节点。
 *
 * 标量节点带 value；容器节点带 children 与 count。key 只存在于对象子节点，
 * 根节点和数组元素没有 key。
 */
export interface JsonTreeNode {
  kind: JsonTreeKind;
  /** 从根开始的唯一路径，例如 $.a[0].b */
  path: string;
  /** 对象属性名；根节点与数组元素为 undefined */
  key?: string;
  /** 标量原值；容器节点为 undefined */
  value?: string | number | boolean | null;
  /** 容器子节点，顺序与 JSON 原文一致 */
  children?: JsonTreeNode[];
  /** 容器直接子项数量，用于折叠摘要 */
  count?: number;
}

/** 容器行的折叠元数据；渲染层据此决定是否可点击。 */
export interface JsonFoldInfo {
  /** 节点路径，也是折叠状态的键 */
  path: string;
  /** 直接子项数量，收起后显示为「N 项」 */
  count: number;
}

/** 单行展示模型；text 不含缩进，缩进由 depth 在渲染时补齐。 */
export interface JsonDisplayLine {
  /** React key；容器头行用路径，结尾行带 #close 后缀 */
  id: string;
  /** 嵌套层级，0 为根 */
  depth: number;
  /** 该行的 JSON 片段，不含缩进与行尾换行 */
  text: string;
  /** 只有对象/数组行才有；空容器同样可折叠 */
  fold?: JsonFoldInfo;
}

/** JSON.parse 只会产出普通对象，这里显式排除数组与 null。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * 生成对象子节点的路径。
 *
 * 为什么不是永远用点号：键名可能包含点、方括号或空格，直接拼接会让
 * `{"a.b":1}` 与 `{"a":{"b":1}}` 得到同一个路径，折叠状态就会串。
 * 断言：输出在兄弟节点间唯一。
 */
export function joinObjectPath(parentPath: string, key: string): string {
  if (IDENTIFIER_KEY.test(key)) {
    return `${parentPath}${PATH_SEPARATOR}${key}`;
  }
  const quoted = JSON.stringify(key);
  return `${parentPath}[${quoted ?? '""'}]`;
}

/** 生成数组元素路径；下标必须用方括号，避免与对象键混淆。 */
export function joinArrayPath(parentPath: string, index: number): string {
  return `${parentPath}[${index}]`;
}

/**
 * 把 JSON.parse 的结果构造成树。
 *
 * 前置条件：value 来自 JSON.parse，因此不会出现 undefined、函数或循环引用。
 * 副作用：无；每次调用返回全新对象，调用方可安全地作为 React 依赖。
 */
export function buildJsonTree(
  value: unknown,
  path: string = ROOT_PATH,
  key?: string,
): JsonTreeNode {
  if (Array.isArray(value)) {
    const children = value.map((child, index) =>
      buildJsonTree(child, joinArrayPath(path, index)),
    );
    return { kind: 'array', path, key, children, count: children.length };
  }

  if (isRecord(value)) {
    const children = Object.entries(value).map(([childKey, child]) =>
      buildJsonTree(child, joinObjectPath(path, childKey), childKey),
    );
    return { kind: 'object', path, key, children, count: children.length };
  }

  if (value === null) {
    return { kind: 'null', path, key, value: null };
  }

  if (typeof value === 'string') {
    return { kind: 'string', path, key, value };
  }

  if (typeof value === 'number') {
    return { kind: 'number', path, key, value };
  }

  if (typeof value === 'boolean') {
    return { kind: 'boolean', path, key, value };
  }

  // JSON.parse 不会走到这里；保留 null 兜底是为了让类型收窄完整，
  // 而不是把不可能的分支交给调用方处理。
  return { kind: 'null', path, key, value: null };
}

/** 收集所有可折叠容器的路径；用于「全部收起」和清理失效状态。 */
export function collectContainerPaths(root: JsonTreeNode): Set<string> {
  const paths = new Set<string>();
  const walk = (node: JsonTreeNode): void => {
    if (node.kind === 'object' || node.kind === 'array') {
      paths.add(node.path);
    }
    for (const child of node.children ?? []) walk(child);
  };
  walk(root);
  return paths;
}

/**
 * 只保留在新树里仍然存在的折叠路径。
 *
 * 输入结构变化时，消失节点的路径会被丢弃；它们下次出现时按展开处理，
 * 不需要在渲染阶段做异常处理。同一份输入重新解析后路径不变，状态得以保留。
 */
export function pruneCollapsed(
  collapsed: ReadonlySet<string>,
  root: JsonTreeNode,
): Set<string> {
  const valid = collectContainerPaths(root);
  const next = new Set<string>();
  for (const path of collapsed) {
    if (valid.has(path)) next.add(path);
  }
  return next;
}

/** 把字符串转成 JSON 字面量；undefined 分支仅为满足类型收窄。 */
function quoteString(value: string): string {
  const quoted = JSON.stringify(value);
  return quoted ?? '""';
}

/** 标量节点的 JSON 文本。 */
function scalarSource(node: JsonTreeNode): string {
  switch (node.kind) {
    case 'string':
      return typeof node.value === 'string' ? quoteString(node.value) : '""';
    case 'number': {
      // 与结果文本使用同一序列化函数：JSON.parse('1e400') 会得到 Infinity，
      // 此时 JSON.stringify 输出 null，树视图也必须跟着显示 null。
      const serialized = JSON.stringify(node.value);
      return serialized ?? 'null';
    }
    case 'boolean':
      return node.value === true ? 'true' : 'false';
    case 'null':
      return 'null';
    default:
      return '';
  }
}

/** 容器的开闭括号；与 kind 一一对应。 */
function bracketsOf(kind: 'object' | 'array'): { open: string; close: string } {
  return kind === 'object' ? { open: '{', close: '}' } : { open: '[', close: ']' };
}

/**
 * 递归追加展示行。
 *
 * 折叠时只输出一行摘要（例如 `"a": { … } 3 项`），不把子树放进结果，
 * 因此收起大节点能直接减少 DOM 行数，而不是靠 CSS 隐藏。
 * isLast 决定行尾逗号，保证展开后的文本与 JSON.stringify 完全一致。
 */
function appendNode(
  node: JsonTreeNode,
  depth: number,
  isLast: boolean,
  collapsed: ReadonlySet<string>,
  lines: JsonDisplayLine[],
): void {
  const comma = isLast ? '' : ',';
  const keyPrefix = node.key === undefined ? '' : `${quoteString(node.key)}: `;

  if (node.kind === 'object' || node.kind === 'array') {
    const brackets = bracketsOf(node.kind);
    const count = node.count ?? 0;
    const isCollapsed = collapsed.has(node.path);
    const fold: JsonFoldInfo = { path: node.path, count };

    // 空容器没有内容可藏，展开时保持 {} / [] 原文；收起后仍给出 0 项摘要，
    // 这样键盘与鼠标对每个容器节点的行为一致。
    if (count === 0) {
      const body = isCollapsed
        ? `${brackets.open} ${ELLIPSIS} ${brackets.close} ${count} 项`
        : `${brackets.open}${brackets.close}`;
      lines.push({ id: node.path, depth, text: `${keyPrefix}${body}${comma}`, fold });
      return;
    }

    if (isCollapsed) {
      lines.push({
        id: node.path,
        depth,
        text: `${keyPrefix}${brackets.open} ${ELLIPSIS} ${brackets.close} ${count} 项${comma}`,
        fold,
      });
      return;
    }

    lines.push({
      id: node.path,
      depth,
      text: `${keyPrefix}${brackets.open}`,
      fold,
    });

    const children = node.children ?? [];
    children.forEach((child, index) => {
      appendNode(child, depth + 1, index === children.length - 1, collapsed, lines);
    });

    lines.push({
      id: `${node.path}${CLOSE_LINE_SUFFIX}`,
      depth,
      text: `${brackets.close}${comma}`,
    });
    return;
  }

  lines.push({ id: node.path, depth, text: `${keyPrefix}${scalarSource(node)}${comma}` });
}

/**
 * 按折叠状态把树展开成逐行模型。
 *
 * 前置条件：collapsed 里的路径应来自同一棵树或已经过 pruneCollapsed；
 * 即使包含失效路径也只是被忽略，不会抛错。
 */
export function buildJsonLines(
  root: JsonTreeNode,
  collapsed: ReadonlySet<string>,
): JsonDisplayLine[] {
  const lines: JsonDisplayLine[] = [];
  appendNode(root, 0, true, collapsed, lines);
  return lines;
}

/**
 * 把一段文本按换行拆成展示行，供压缩结果使用。
 *
 * 压缩后的 JSON 通常只有一行，但仍按换行拆分，避免将来输出里出现
 * 换行时把多行内容挤进同一个行号。
 */
export function buildTextLines(text: string): JsonDisplayLine[] {
  return text.split('\n').map((line, index) => ({
    id: `text-${index}`,
    depth: 0,
    text: line,
  }));
}
