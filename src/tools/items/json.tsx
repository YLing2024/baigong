/**
 * JSON 格式化工具。
 *
 * 职责：解析输入，产出格式化/压缩文本，并把格式化结果渲染成带行号、
 * 语法高亮和节点折叠的只读树视图；复制按钮始终取纯文本结果。
 * 边界：词法切分在 json.tokenize.ts，树与路径在 json.tree.ts；本文件
 * 只持有交互状态与 DOM 结构。
 *
 * 性能护栏：格式化后行数超过 MAX_TREE_LINES 时降级为纯文本，避免一次
 * 生成上万个行节点与 token 节点卡住主线程。
 */
import { useMemo, useState } from 'react';
import { CopyButton } from '../../components/CopyButton';
import {
  tokenizeJson,
  type JsonToken,
} from './json.tokenize';
import {
  JSON_INDENT_WIDTH,
  buildJsonLines,
  buildJsonTree,
  buildTextLines,
  collectContainerPaths,
  pruneCollapsed,
  type JsonDisplayLine,
  type JsonTreeNode,
} from './json.tree';
import './json.css';

/** 压缩结果不保留缩进，0 是 JSON.stringify 的压缩语义。 */
const MINIFY_INDENT = 0;

/**
 * 树视图行数上限。
 *
 * 每行至少一个 DOM 行节点，容器行另有折叠按钮与 token 节点；按 2000 行
 * 估算已接近交互仍流畅的上限，再高时折叠带来的收益小于渲染与滚动卡顿，
 * 因此统一降级为纯文本。
 */
const MAX_TREE_LINES = 2000;

/** JSON.parse 的错误信息里通常带 "position N"，用它换算出更直观的行列。 */
const ERROR_POSITION_PATTERN = /position (\d+)/;

/** 新版 V8 会直接给 "line L column C"，有它就不必再按偏移量换算。 */
const ERROR_LINE_COLUMN_PATTERN = /line (\d+) column (\d+)/;

/** 一次格式化/压缩的完整结果；text 同时用于展示与复制。 */
interface JsonResult {
  tree: JsonTreeNode;
  text: string;
  mode: 'pretty' | 'minify';
  /** 格式化后的行数，与当前模式无关，用于统一判断是否降级 */
  prettyLineCount: number;
}

/** 带 token 的展示行；token 在渲染前一次性切好。 */
interface TokenizedLine {
  line: JsonDisplayLine;
  tokens: JsonToken[];
}

/**
 * JSON 工具的根组件。
 *
 * 状态：input 为输入原文；result 为最近一次成功结果；collapsed 按节点路径
 * 记录折叠状态。折叠只影响展示，不影响 result.text，因此复制内容不变。
 */
export default function JsonTool() {
  const [input, setInput] = useState('{"name":"百工","tools":8,"local":true}');
  const [result, setResult] = useState<JsonResult | null>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const [error, setError] = useState('');

  function run(mode: 'pretty' | 'minify') {
    setError('');
    setResult(null);
    if (!input.trim()) return;

    try {
      const parsed: unknown = JSON.parse(input);
      const tree = buildJsonTree(parsed);
      const pretty = JSON.stringify(parsed, null, JSON_INDENT_WIDTH);
      const text = mode === 'pretty' ? pretty : JSON.stringify(parsed, null, MINIFY_INDENT);

      setResult({
        tree,
        text,
        mode,
        prettyLineCount: pretty.split('\n').length,
      });
      // 同一份输入重新解析时路径不变，折叠状态自然保留；结构变化的失效
      // 路径在这里被丢弃，新节点按展开处理，渲染阶段不需要兜异常。
      setCollapsed((previous) => pruneCollapsed(previous, tree));
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      const lineColumn = ERROR_LINE_COLUMN_PATTERN.exec(message);
      const positionMatch = ERROR_POSITION_PATTERN.exec(message);
      if (lineColumn) {
        setError(`第 ${lineColumn[1]} 行第 ${lineColumn[2]} 列：${message}`);
      } else if (positionMatch) {
        const position = Number(positionMatch[1]);
        const before = input.slice(0, position);
        const line = before.split('\n').length;
        const column = position - before.lastIndexOf('\n');
        setError(`第 ${line} 行第 ${column} 列：${message}`);
      } else {
        setError(message);
      }
    }
  }

  function togglePath(path: string) {
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  }

  function clear() {
    setInput('');
    setResult(null);
    setCollapsed(new Set());
    setError('');
  }

  const containerPaths = useMemo(
    () => (result ? collectContainerPaths(result.tree) : new Set<string>()),
    [result],
  );

  const canFold =
    result !== null &&
    result.mode === 'pretty' &&
    result.prettyLineCount <= MAX_TREE_LINES &&
    containerPaths.size > 0;

  const display = useMemo(() => {
    if (!result) return null;

    if (result.prettyLineCount > MAX_TREE_LINES) {
      return { kind: 'plain' as const, text: result.text };
    }

    const sourceLines =
      result.mode === 'pretty'
        ? buildJsonLines(result.tree, collapsed)
        : buildTextLines(result.text);

    const lines: TokenizedLine[] = sourceLines.map((line) => ({
      line,
      tokens: tokenizeJson(line.text),
    }));
    return { kind: 'code' as const, lines };
  }, [result, collapsed]);

  return (
    <div className="bg-panel">
      <label className="bg-field-label" htmlFor="json-in">
        输入
      </label>
      <textarea
        id="json-in"
        className="bg-textarea"
        value={input}
        onChange={(event) => setInput(event.target.value)}
        spellCheck={false}
        placeholder="粘贴 JSON"
      />
      <div className="bg-row bg-json-actions">
        <button className="bg-btn bg-btn-primary" onClick={() => run('pretty')}>
          格式化
        </button>
        <button className="bg-btn" onClick={() => run('minify')}>
          压缩
        </button>
        <CopyButton text={result?.text ?? ''} />
        <button className="bg-btn" onClick={clear}>
          清空
        </button>
      </div>
      <div className="bg-row bg-json-fold-actions">
        <button
          className="bg-btn"
          onClick={() => setCollapsed(new Set())}
          disabled={!canFold}
        >
          全部展开
        </button>
        <button
          className="bg-btn"
          onClick={() => setCollapsed(new Set(containerPaths))}
          disabled={!canFold}
        >
          全部收起
        </button>
      </div>
      {error && <div className="bg-err">{error}</div>}
      {result && (
        <>
          <div className="bg-field-label bg-json-output-label" id="json-out-label">
            结果 · {result.text.length} 字符
          </div>
          {display?.kind === 'plain' && (
            <p className="bg-json-hint" role="note">
              格式化结果超过 {MAX_TREE_LINES} 行，已切换为纯文本，语法高亮与折叠已关闭。
            </p>
          )}
          {display?.kind === 'plain' ? (
            <pre className="bg-json-plain">{display.text}</pre>
          ) : (
            <div
              className="bg-json-view"
              role="region"
              aria-labelledby="json-out-label"
              tabIndex={0}
            >
              {display?.lines.map((entry, index) => (
                <JsonLine
                  key={entry.line.id}
                  line={entry.line}
                  tokens={entry.tokens}
                  lineNumber={index + 1}
                  folded={entry.line.fold ? collapsed.has(entry.line.fold.path) : false}
                  onToggle={togglePath}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

interface JsonLineProps {
  line: JsonDisplayLine;
  tokens: JsonToken[];
  lineNumber: number;
  folded: boolean;
  onToggle: (path: string) => void;
}

/**
 * 渲染单行。
 *
 * 行号列不能被选中（否则手动复制会混入行号）；折叠按钮用原生 button，
 * Enter/Space 与 aria-expanded 由浏览器免费提供，不需要额外键盘处理。
 */
function JsonLine({ line, tokens, lineNumber, folded, onToggle }: JsonLineProps) {
  const fold = line.fold;
  const content = tokens.map((token, index) => (
    <span key={`${line.id}-${index}`} className={`bg-json-tok bg-json-tok-${token.kind}`}>
      {token.text}
    </span>
  ));

  return (
    <div className="bg-json-line">
      <span className="bg-json-ln" aria-hidden="true">
        {lineNumber}
      </span>
      <span className="bg-json-code">
        {line.depth > 0 && (
          <span className="bg-json-indent">{' '.repeat(line.depth * JSON_INDENT_WIDTH)}</span>
        )}
        {fold ? (
          <button
            type="button"
            className="bg-json-fold"
            onClick={() => onToggle(fold.path)}
            aria-expanded={!folded}
            title={folded ? '展开节点' : '收起节点'}
          >
            <span className="bg-json-caret" aria-hidden="true">
              {folded ? '\u25b8' : '\u25be'}
            </span>
            {content}
          </button>
        ) : (
          <>
            <span className="bg-json-caret" aria-hidden="true">
              {' '}
            </span>
            {content}
          </>
        )}
      </span>
    </div>
  );
}
