/**
 * JSON 树、路径与折叠状态测试。
 *
 * 覆盖路径唯一性、子项计数、折叠摘要，以及「同输入保留、结构变化回落」
 * 这条最容易在 UI 状态里写错的规则。
 */
import { describe, expect, it } from 'vitest';
import {
  JSON_INDENT_WIDTH,
  ROOT_PATH,
  buildJsonLines,
  buildJsonTree,
  collectContainerPaths,
  pruneCollapsed,
  type JsonTreeNode,
} from './json.tree';

/** 递归取出树上全部路径，用于唯一性断言。 */
function allPaths(node: JsonTreeNode): string[] {
  return [node.path, ...(node.children ?? []).flatMap((child) => allPaths(child))];
}

/** 统计标量叶子数量，用来验证嵌套结构没有丢节点。 */
function leafCount(node: JsonTreeNode): number {
  if (node.kind !== 'object' && node.kind !== 'array') return 1;
  return (node.children ?? []).reduce((sum, child) => sum + leafCount(child), 0);
}

/** 把展示行还原成带缩进的文本，便于和 JSON.stringify 对比。 */
function renderText(root: JsonTreeNode, collapsed: ReadonlySet<string>): string {
  return buildJsonLines(root, collapsed)
    .map((line) => `${' '.repeat(line.depth * JSON_INDENT_WIDTH)}${line.text}`)
    .join('\n');
}

describe('buildJsonTree', () => {
  it('嵌套对象与数组的路径唯一且符合点号/下标写法', () => {
    const tree = buildJsonTree({
      a: [{ b: 1 }, 2],
      'a.b': 3,
      list: [true, null],
    });
    const paths = allPaths(tree);

    expect(tree.path).toBe(ROOT_PATH);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toContain('$.a');
    expect(paths).toContain('$.a[0].b');
    expect(paths).toContain('$.a[1]');
    expect(paths).toContain('$["a.b"]');
    expect(paths).toContain('$.list[1]');
  });

  it('标量叶子数量与原文一致，嵌套结构不丢节点', () => {
    const tree = buildJsonTree({ a: [1, { b: true }], c: null, d: 'x' });
    expect(leafCount(tree)).toBe(4);
  });

  it('容器节点记录直接子项数，标量节点不产生 children', () => {
    const tree = buildJsonTree({ a: [1, 2, 3], b: { c: 'x' }, d: null });

    expect(tree.count).toBe(3);
    expect(tree.children?.find((child) => child.key === 'a')?.count).toBe(3);
    expect(tree.children?.find((child) => child.key === 'b')?.count).toBe(1);
    expect(tree.children?.find((child) => child.key === 'd')?.children).toBeUndefined();
  });
});

describe('buildJsonLines', () => {
  it('展开状态下逐行拼回的结果与 JSON.stringify 完全一致', () => {
    const value = {
      name: '百工',
      tools: [8, true, null],
      nested: { text: '{not: structure}', quote: 'a"b' },
      empty: {},
    };

    expect(renderText(buildJsonTree(value), new Set())).toBe(
      JSON.stringify(value, null, JSON_INDENT_WIDTH),
    );
  });

  it('数字序列化与 JSON.stringify 保持一致，含解析出的 Infinity', () => {
    const value: unknown = JSON.parse('1e400');
    expect(renderText(buildJsonTree(value), new Set())).toBe('null');
  });

  it('收起对象与数组后显示摘要，并带上正确的项数与行尾逗号', () => {
    const value = { a: [1, 2, 3], b: { c: 1, d: 2, e: 3, f: 4, g: 5 }, z: 0 };
    const tree = buildJsonTree(value);
    const lines = buildJsonLines(tree, new Set(['$.a', '$.b']));

    expect(lines.find((line) => line.fold?.path === '$.a')).toMatchObject({
      text: '"a": [ \u2026 ] 3 项,',
      fold: { path: '$.a', count: 3 },
    });
    expect(lines.find((line) => line.fold?.path === '$.b')).toMatchObject({
      text: '"b": { \u2026 } 5 项,',
      fold: { path: '$.b', count: 5 },
    });
    // 根节点的结尾逗号由 isLast 决定，z 是最后一项，不应有逗号。
    expect(lines.some((line) => line.text === '"z": 0')).toBe(true);
  });

  it('空容器收起后仍给出 0 项摘要，且不丢行', () => {
    const lines = buildJsonLines(buildJsonTree({ empty: [] }), new Set(['$.empty']));
    expect(lines.find((line) => line.fold?.path === '$.empty')).toMatchObject({
      text: '"empty": [ \u2026 ] 0 项',
      fold: { path: '$.empty', count: 0 },
    });
  });
});

describe('折叠状态', () => {
  it('同一份输入重新解析后，原有路径全部保留', () => {
    const collapsed = new Set(['$.a', '$.a[0]']);
    const reparsed = buildJsonTree({ a: [{ b: 1 }] });

    expect(pruneCollapsed(collapsed, reparsed)).toEqual(collapsed);
    expect(
      buildJsonLines(reparsed, collapsed).find((line) => line.fold?.path === '$.a')?.text,
    ).toBe('"a": [ \u2026 ] 1 项');
  });

  it('结构变化时丢弃失效路径，不抛错并自然回到展开', () => {
    const collapsed = new Set(['$.a', '$.a[0]']);
    const changed = buildJsonTree({ a: 1, b: [2] });

    expect(pruneCollapsed(collapsed, changed)).toEqual(new Set());
    expect(() => buildJsonLines(changed, collapsed)).not.toThrow();
    expect(buildJsonLines(changed, collapsed).map((line) => line.text)).toContain('"a": 1,');
  });

  it('全部收起覆盖所有容器路径，含根节点', () => {
    const tree = buildJsonTree({ a: [1, { b: 2 }] });
    expect(collectContainerPaths(tree)).toEqual(
      new Set(['$', '$.a', '$.a[1]']),
    );
  });
});
