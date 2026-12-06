import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { prefetchAllTools, prefetchRouteTool } from './tools/prefetch';
import './styles/tokens.css';
import './styles/base.css';

// 深链命中某个工具时先发起请求，让它在 React 挂载的同时就在飞——
// 放在 render 之后的话，首帧一定先画骨架再补内容，白闪一下。
prefetchRouteTool();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// 其余工具在浏览器空闲时补齐，不阻塞首屏；失败也不影响已加载内容。
prefetchAllTools();
