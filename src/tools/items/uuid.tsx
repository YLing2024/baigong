import { CopyButton } from '../../components/CopyButton';
import { useState } from 'react';
import {
  generateUuids,
  parseUuid,
  UUID_NAMESPACES,
  UUID_VERSIONS,
  type NamespacePreset,
  type UuidVersion,
} from './uuid.core';
import './uuid.css';

/** 命名空间下拉的取值：四个 RFC 预设之外，允许手填任意 UUID。 */
type NamespaceChoice = NamespacePreset | 'custom';

/** 下拉展示文案与 RFC 9562 附录 B 的固定名称对应。 */
const NAMESPACE_LABELS: Record<NamespacePreset, string> = {
  DNS: 'DNS',
  URL: 'URL',
  OID: 'OID',
  X500: 'X500',
};

/**
 * UUID 生成工具。
 *
 * 只负责收集数量、版本、命名空间与名称并渲染结果；生成逻辑全部在
 * uuid.core.ts 的同步纯函数里，便于在 node 环境单测 RFC 向量。
 */
export default function UuidTool() {
  const [count, setCount] = useState(5);
  const [upper, setUpper] = useState(false);
  const [hyphen, setHyphen] = useState(true);
  const [prefix, setPrefix] = useState('');
  const [version, setVersion] = useState<UuidVersion>('v4');
  const [namespaceChoice, setNamespaceChoice] = useState<NamespaceChoice>('DNS');
  const [customNamespace, setCustomNamespace] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [list, setList] = useState<string[]>([]);

  const needsNamespace = version === 'v3' || version === 'v5';
  const namespace =
    namespaceChoice === 'custom' ? customNamespace : UUID_NAMESPACES[namespaceChoice];

  function run(n = count) {
    if (needsNamespace && !parseUuid(namespace)) {
      setError('命名空间必须是合法的 UUID');
      setList([]);
      return;
    }
    setError('');

    const ids = generateUuids({ version, count: n, namespace, name });
    const out: string[] = [];
    for (let id of ids) {
      if (!hyphen) id = id.replace(/-/g, '');
      if (upper) id = id.toUpperCase();
      out.push(prefix + id);
    }
    setList(out);
  }

  return (
    <div className="bg-panel">
      <div className="bg-row">
        <label className="bg-uuid-field">
          <span className="bg-field-label bg-uuid-field-label">
            数量
          </span>
          <input
            className="bg-input bg-uuid-count"
            type="number"
            min={1}
            max={1000}
            value={count}
            onChange={(e) => setCount(Math.max(1, Math.min(1000, Number(e.target.value) || 1)))}
          />
        </label>
        <label className="bg-uuid-field">
          <span className="bg-field-label bg-uuid-field-label">
            前缀
          </span>
          <input
            className="bg-input bg-uuid-prefix"
            value={prefix}
            onChange={(e) => setPrefix(e.target.value)}
            placeholder="user_"
          />
        </label>
        <label className="bg-uuid-field">
          <span className="bg-field-label bg-uuid-field-label">
            版本
          </span>
          <select
            className="bg-input bg-uuid-version"
            value={version}
            onChange={(e) => setVersion(e.target.value as UuidVersion)}
          >
            {UUID_VERSIONS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
      </div>
      {needsNamespace && (
        <div className="bg-row bg-uuid-named-row">
          <label className="bg-uuid-field">
            <span className="bg-field-label bg-uuid-field-label">
              命名空间
            </span>
            <select
              className="bg-input bg-uuid-namespace"
              value={namespaceChoice}
              onChange={(e) => setNamespaceChoice(e.target.value as NamespaceChoice)}
            >
              {(Object.keys(NAMESPACE_LABELS) as NamespacePreset[]).map((item) => (
                <option key={item} value={item}>
                  {NAMESPACE_LABELS[item]}
                </option>
              ))}
              <option value="custom">自定义</option>
            </select>
          </label>
          {namespaceChoice === 'custom' && (
            <label className="bg-uuid-field">
              <span className="bg-field-label bg-uuid-field-label">
                自定义命名空间
              </span>
              <input
                className="bg-input bg-uuid-custom-ns"
                value={customNamespace}
                onChange={(e) => setCustomNamespace(e.target.value)}
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                spellCheck={false}
              />
            </label>
          )}
          <label className="bg-uuid-field">
            <span className="bg-field-label bg-uuid-field-label">
              名称
            </span>
            <input
              className="bg-input bg-uuid-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="允许为空"
            />
          </label>
        </div>
      )}
      <div className="bg-row">
        <label className="bg-uuid-check">
          <input type="checkbox" checked={hyphen} onChange={(e) => setHyphen(e.target.checked)} />
          保留连字符
        </label>
        <label className="bg-uuid-check">
          <input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} />
          全大写
        </label>
      </div>
      {needsNamespace && error && <p className="bg-err">{error}</p>}
      <div className="bg-row bg-uuid-actions">
        <button className="bg-btn bg-btn-primary" onClick={() => run()}>
          生成
        </button>
        <CopyButton text={list.join('\n')} label="复制全部" />
        <button className="bg-btn" onClick={() => setList([])}>
          清空
        </button>
      </div>
      {needsNamespace && count > 1 && (
        <p className="bg-field-label">
          v3 / v5 由命名空间与名称决定，同一输入必然得到同一个 UUID。
        </p>
      )}
      {list.length > 0 && (
        <>
          <label className="bg-field-label bg-uuid-output-label">
            结果 · {list.length} 个
          </label>
          <textarea
            className="bg-textarea bg-uuid-output"
            value={list.join('\n')}
            readOnly
            spellCheck={false}
          />
        </>
      )}
    </div>
  );
}
