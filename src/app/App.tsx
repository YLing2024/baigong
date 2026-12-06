/**
 * 应用外壳。
 *
 * 职责：只负责整体布局（顶栏、内容区、页脚）、文档标题和路由分发。
 * 目录页、工具页、懒加载管理分别在 pages/ 与 app/ToolHost 中实现。
 * 边界：不包含搜索、分类、工具加载等具体逻辑。
 */
import { useEffect } from 'react';
import { Footer } from '../components/Footer';
import { Logo } from '../components/Logo';
import { ThemeToggle } from '../components/ThemeToggle';
import { Catalog } from '../pages/Catalog';
import { ToolPage } from '../pages/ToolPage';
import { findTool } from '../tools/registry';
import { useRoute } from './Router';
import '../styles.css';

export default function App() {
  const route = useRoute();
  const tool = route ? findTool(route) : undefined;

  useEffect(() => {
    document.title = tool ? `${tool.name} · 百工` : '百工 · 工具集合';
  }, [tool]);

  return (
    <div className="shell">
      <header className="topbar">
        <a className="brand" href="#/">
          <Logo />
          <span className="brand-text">
            <span className="brand-cn">百工</span>
            <span className="brand-en">BAIGONG</span>
          </span>
        </a>
        <div className="topbar-spacer" />
        <ThemeToggle />
      </header>

      {tool ? <ToolPage tool={tool} /> : <Catalog />}
      <Footer />
    </div>
  );
}
