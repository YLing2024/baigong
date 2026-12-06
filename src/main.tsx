import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { prefetchAllTools } from './tools/prefetch';
import './styles/tokens.css';
import './styles/base.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// 首屏渲染之后再排空闲预取，不阻塞首屏；失败也不会影响已加载内容。
prefetchAllTools();
