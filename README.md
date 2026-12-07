# 百工 · Baigong

浏览器里就能用的工具集合，计算全部在本地完成。

[![License: MIT](https://img.shields.io/badge/License-MIT-c08a3e.svg)](LICENSE)
[![React](https://img.shields.io/badge/React-19-171a21.svg)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-8-171a21.svg)](https://vite.dev)

> 百工之事，皆圣人之作也。 ——《周礼·考工记》

## 它是什么

一个静态单页应用：八个工具按 `/<id>` 路径访问，每个工具是一个独立的动态
chunk，首屏只有目录页。工具本身不联网、不留副本，输入输出都停在浏览器里。

站上唯一需要服务端的东西是**收藏清单**——它要跟着账号走、换设备也在，所以
存在一个独立的小服务里（[baigong-api](../baigong-api)，Go + MySQL）。前端
只调 `/api/favorites` 三个接口，没有账号体系，身份由部署侧的网关注入。
除此之外没有任何后端：没有上传、没有日志回收、没有云端计算。

## 工具

| 工具 | 路径 | 做的事 |
|---|---|---|
| JSON 格式化 | `/json` | 格式化、压缩、校验，带行号、语法高亮与节点折叠；超过 2000 行自动降级为纯文本 |
| Base64 编解码 | `/base64` | UTF-8 文本与 Base64 互转，支持多行输入 |
| URL 编解码 | `/url` | `encodeURIComponent` / `decodeURIComponent`，附查询参数拆解 |
| 哈希计算 | `/hash` | SHA-1 / SHA-256 / SHA-384 / SHA-512 |
| UUID 生成 | `/uuid` | v1 / v3 / v4 / v5 / v6 / v7，v3 与 v5 可选命名空间与名称 |
| 时间戳转换 | `/timestamp` | 秒/毫秒自动识别，本地时间与 ISO 8601 (UTC) 对照，选择器按本地时区解释 |
| 颜色转换 | `/color` | HEX / RGB / HSL 三分区双向联动，WCAG 对比度；取色器可输入色值、带预设色 |
| 文本统计 | `/text` | 字符、不含空格、中文字数、英文词数、行数、UTF-8 字节、预计阅读时长 |

## 依赖

运行时只有 React 19 与 antd。

antd **只为颜色工具的取色器引入**：`ColorPicker` 连同 `ConfigProvider` 一起
被这个工具的动态 chunk 带走，不进首屏。代价是这个 chunk 明显大于其他工具
（压缩后约 137 KB，其余工具各自都在 4 KB 以内）；换来可输入色值、预设色和
统一的键盘/触屏交互。其余页面使用站点自己的设计令牌与样式，不引入 antd 的
全局 reset。

## 开发

```bash
pnpm install
pnpm dev         # 本地开发
pnpm typecheck   # tsc -b
pnpm lint        # oxlint src
pnpm test        # vitest run
pnpm build       # 产物在 dist/
```

Node 20 起。构建产物是纯静态文件，`base` 固定为 `/`，资源引用是 `/assets/*`
绝对路径。

## 部署

静态托管只要做两件事：

1. 未命中的路径回落到 `index.html`（深链 `/json` 靠这个进来，前端自己解析
   `location.pathname`，不引入路由库）
2. `/assets/*` 长期缓存（文件名带内容哈希），`index.html` 不缓存

`public/404.html` 会原样进 `dist/`，交给托管侧配置为真正的 404 页。

收藏接口由同域反代到 baigong-api，前端不持有任何环境变量、也没有构建期配置。

## 加一个工具

1. 新建 `src/tools/items/<id>.tsx`，默认导出组件。根节点用 `bg-panel`，共享
   控件类（`bg-textarea`、`bg-btn` 等）来自 `src/styles/tool.css`。
2. 同目录新建 `<id>.css`，只写该工具的微调样式，类名统一 `.bg-<id>-*`，并在
   组件顶部 `import './<id>.css'`；`cssCodeSplit` 会让这份 CSS 跟着工具 chunk
   一起加载。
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

`defineTool` 在编译期校验字段；开发环境下注册表还会断言 id 唯一、`glyph`
非空、`summary` 不超过 40 字。

## 加载策略

- 首屏只加载目录页与主 chunk
- 直接打开 `/<id>` 深链时，当前工具在 `render()` 之前就发起请求，避免首帧
  先画骨架再补内容
- 其余工具在 `requestIdleCallback` 里补齐（`timeout: 2000`），不支持该 API 的
  浏览器退回 200 ms 定时器
- 未命中缓存时显示与面板结构相近的骨架（`ToolSkeleton`），不是文字占位
- 预取失败不影响使用，点击时仍会重新加载

## 公共能力

平台能力放 `src/lib/` 与 `src/components/`，不在各工具里重复实现：

| 能力 | 位置 | 说明 |
|---|---|---|
| 复制到剪贴板 | `lib/clipboard.ts` + `components/CopyButton.tsx` | 自动回退 `execCommand`，失败不抛错，点击后短暂显示「已复制」 |

```tsx
import { CopyButton } from '../../components/CopyButton';

<CopyButton text={output} />                        // 默认「复制结果」
<CopyButton text={list.join('\n')} label="复制全部" />
```

需要感知主题的工具可以声明 props，不需要就完全不写参数：

```tsx
export default function MyTool({ context }: ToolProps) {
  const dark = context?.isDark ?? false;
  // …
}
```

## 收藏

- 目录页每张卡片右上角有星标，「收藏」是筛选条里的一个虚拟分类
- 状态在 `src/favorites/FavoritesContext.tsx`，与 `/api/favorites` 同步
- 切换是乐观更新：先改界面再发请求，失败回滚
- 首次加载失败按空集合处理，界面照常可用

## 设计

- 配色：墨 `#171A21` / 赭 `#C08A3E` / 纸 `#F5F0E6`
- 标志：双环 + 四方刻线 + 「百工」竖排
- 字体：正文无衬线，标题衬线（Noto Serif CJK）
- 深浅色跟随系统，可手动切换，选择记在 `localStorage` 的 `baigong.theme`；
  首屏前由 `index.html` 内联脚本定主题，避免闪白

## License

MIT
