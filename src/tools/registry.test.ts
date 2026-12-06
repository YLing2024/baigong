/**
 * 注册表契约测试。
 *
 * 覆盖 id 唯一、查找、分类合法、glyph 非空与 summary 长度，防止新增工具时
 * 破坏目录页与开发期自检的约定。
 */
import { describe, expect, it } from 'vitest';
import { CATEGORIES, TOOLS, findTool, toolCount } from './registry';
import { CATEGORY_LABEL, type ToolCategory } from './types';

describe('工具注册表', () => {
  it('id 唯一', () => {
    const ids = TOOLS.map((tool) => tool.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('每个工具都能被 findTool 找到', () => {
    for (const tool of TOOLS) {
      expect(findTool(tool.id)).toBe(tool);
    }
    expect(toolCount).toBe(TOOLS.length);
  });

  it('分类都在合法集合内', () => {
    const valid = new Set<ToolCategory>(Object.keys(CATEGORY_LABEL) as ToolCategory[]);
    for (const tool of TOOLS) {
      expect(valid.has(tool.category)).toBe(true);
      expect(CATEGORIES).toContain(tool.category);
    }
  });

  it('筛选分类有序且无重复', () => {
    expect(new Set(CATEGORIES).size).toBe(CATEGORIES.length);
    expect(CATEGORIES).toEqual([
      'text',
      'encode',
      'time',
      'web',
      'image',
      'dev',
    ]);
  });

  it('glyph 非空', () => {
    for (const tool of TOOLS) {
      expect(tool.glyph.trim().length).toBeGreaterThan(0);
    }
  });

  it('summary 不超过 40 字', () => {
    for (const tool of TOOLS) {
      expect([...tool.summary].length).toBeLessThanOrEqual(40);
    }
  });
});
