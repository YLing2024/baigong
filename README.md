# 百工 · Baigong

一个在浏览器里就能用的工具集合。所有计算在本地完成，**没有任何数据被上传**。

[![License: MIT](https://img.shields.io/badge/License-MIT-c08a3e.svg)](LICENSE)
[![React](https://img.shields.io/badge/React-19-171a21.svg)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-8-171a21.svg)](https://vite.dev)

> 百工之事，皆圣人之作也。 ——《周礼·考工记》

## 为什么

在线工具站大多要先登录、要上传、页面上堆满广告。百工只做三件事：

1. **纯本地** —— 计算都在你的浏览器里跑，抓包也看不到请求体
2. **零依赖后端** —— 纯静态站点，扔到任何静态托管上就能用
3. **快** —— 首屏只有一个目录页，工具按需加载

## 现有的工具

| 工具 | 说明 |
|---|---|
| JSON 格式化 | 格式化、压缩、校验，报错带行列号 |
| Base64 编解码 | 完整支持 UTF-8，多行输入 |
| URL 编解码 | encodeURIComponent / decodeURIComponent，附查询参数拆解 |
| 哈希计算 | SHA-1 / SHA-256 / SHA-384 / SHA-512 |
| UUID 生成 | 批量 v4，可选去连字符、大写、前缀 |
| 时间戳转换 | 秒/毫秒自动识别，多时区对照 |
| 颜色转换 | HEX / RGB / HSL 三分区联动输入 + WCAG 对比度，取色器可输入色值、带预设色 |
| 文本统计 | 字符、词、行、字节、预计阅读时长 |

## 依赖

站点是纯静态、零后端，唯一的 UI 依赖是 [antd](https://ant.design)，且只被颜色工具
按需加载——`ColorPicker` 随该工具的动态 chunk 进入，不增加首屏体积。

这是有意的取舍：为了一个取色器引入整套组件库，换来可输入色值、预设色与统一的键盘/
触屏交互。其余页面仍使用站点自己的设计令牌与样式，不引入 antd 的全局 reset。

## 开发

```bash
pnpm install
pnpm dev        # 本地开发
pnpm typecheck  # 类型检查
pnpm lint       # oxlint
pnpm test       # vitest
pnpm build      # 产物在 dist/
```

产物是纯静态文件，`base: './'` 意味着它可以挂在任意路径下。

## 加一个工具

1. 新建 `src/tools/items/<id>.tsx`，默认导出组件。根节点用 `bg-panel`，
   共享控件类（`bg-textarea`、`bg-btn` 等）来自 `src/styles/tool.css`。
2. 同目录新建 `<id>.css`，只写该工具的微调样式，类名统一 `.bg-<id>-*`，
   并在组件顶部 `import './<id>.css'`。Vite 会把这份 CSS 跟着工具 chunk 一起加载。
3. 在 `src/tools/registry.ts` 里用 `defineTool()` 注册：

```ts
defineTool({
  id: 'my-tool',
  name: '我的工具',
  nameEn: 'My Tool',
  summary: '一句话说明它做什么。',
  category: 'dev',
  keywords: ['关键字', '用于搜索'],
  glyph: '我',
  load: () => import('./items/my-tool'),
})
```

`defineTool` 会在编译期校验字段类型与必填的 `id`；开发环境下注册表还会检查
id 唯一、`glyph` 非空、`summary` 不超过 40 字。

路由用路径（`/my-tool`），静态托管需要把未命中的路径回落到 `index.html`
（本仓库的 nginx 用 `try_files $uri $uri/ /index.html`），前端自己解析
`location.pathname`；不引入路由库。旧的 hash 工具链接会自动迁移到路径。

### 加载策略

首屏只加载目录页。`main.tsx` 在挂载后通过 `requestIdleCallback` 空闲预取全部
工具 chunk（8 个合计约 18 KB），点开工具时通常已经命中缓存，直接同步渲染。
直接访问 `/<id>` 深链时，当前工具会在 `render()` 之前就发起请求，不等空闲队列，
避免首帧先画骨架再补内容的闪动。

未命中缓存时显示的是与面板结构相近的骨架屏（`ToolSkeleton`），不是文字占位。

### 公共能力

平台能力不要在各工具里重复实现，统一放 `src/lib/`：

| 能力 | 位置 | 说明 |
|---|---|---|
| 复制到剪贴板 | `lib/clipboard.ts` + `components/CopyButton.tsx` | 自动回退 `execCommand`，失败不抛错，点击后短暂显示「已复制」 |

用法：

```tsx
import { CopyButton } from '../../components/CopyButton';

<CopyButton text={output} />              // 默认「复制结果」
<CopyButton text={list.join('\n')} label="复制全部" />
```

工具需要感知主题时，可以声明 props：

```tsx
export default function MyTool({ context }: ToolProps) {
  const dark = context?.isDark ?? false;
  // …
}
```

不需要就完全不写参数——宿主传了多余的 props，对现有工具没有任何影响。

## 收藏

目录页每个工具有星标，收藏清单存在服务端（独立项目 [baigong-api](../baigong-api)），
换设备也在。

- 「收藏」是目录页的一个筛选分类，和文本/编码/时间并列
- 切换是乐观更新：先改界面再发请求，失败自动回滚
- 站点整站走 SSO，收藏接口由网关注入身份

## 设计

- 配色：墨 `#171A21` / 赭 `#C08A3E` / 纸 `#F5F0E6`
- 标志：双环 + 四方刻线 + 「百工」竖排（徽章式）
- 字体：正文用无衬线，标题用衬线（Noto Serif CJK）
- 深浅色跟随系统，可手动切换并记忆

## License

MIT
