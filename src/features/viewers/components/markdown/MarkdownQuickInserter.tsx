import React, { useState } from 'react';

export interface MarkdownQuickInserterProps {
  caretLeft: number;
  caretTop: number;
  cursorLine: number;
  cursorColumn: number;
  containerWidth: number;
  isVisible: boolean;
  locale?: string;
  onInsert: (snippet: string) => void;
}

interface QuickSnippet {
  id: string;
  label: string;
  icon: string;
  title: string;
  snippet: string;
}

const SNIPPETS: QuickSnippet[] = [
  {
    id: 'h1',
    label: '一级标题',
    icon: 'H1',
    title: '一级标题',
    snippet: '# 标题内容\n',
  },
  {
    id: 'h2',
    label: '标题',
    icon: 'H2',
    title: '二级标题',
    snippet: '## 章节标题\n',
  },
  {
    id: 'h3',
    label: '三级标题',
    icon: 'H3',
    title: '三级标题',
    snippet: '### 子节标题\n',
  },
  {
    id: 'table',
    label: '表格',
    icon: '⊞',
    title: '三列表格',
    snippet: '| 字段名称 | 类型 | 说明 |\n|---|---|---|\n| id | string | 唯一标识符 |\n| status | enum | 当前状态 |\n',
  },
  {
    id: 'todo',
    label: '待办',
    icon: '☑',
    title: '交互式任务清单',
    snippet: '- [ ] 待办事项\n',
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    icon: 'TS',
    title: 'TypeScript 代码块',
    snippet: '```typescript\nconst value: string = \'OmniView\';\n```\n',
  },
  {
    id: 'alert-note',
    label: 'Note',
    icon: 'ℹ️',
    title: 'GitHub Alert - Note',
    snippet: '> [!NOTE]\n> 这是一个提示信息。\n',
  },
  {
    id: 'alert-tip',
    label: 'Tip',
    icon: '💡',
    title: 'GitHub Alert - Tip',
    snippet: '> [!TIP]\n> 这是一个实用建议。\n',
  },
  {
    id: 'alert-important',
    label: 'Important',
    icon: '❗',
    title: 'GitHub Alert - Important',
    snippet: '> [!IMPORTANT]\n> 这是一个重要信息。\n',
  },
  {
    id: 'alert-warning',
    label: 'Warning',
    icon: '⚠️',
    title: 'GitHub Alert - Warning',
    snippet: '> [!WARNING]\n> 这是一个警告信息。\n',
  },
  {
    id: 'alert-caution',
    label: 'Caution',
    icon: '🛑',
    title: 'GitHub Alert - Caution',
    snippet: '> [!CAUTION]\n> 这是一个风险提示。\n',
  },
  {
    id: 'tabs',
    label: '标签页',
    icon: '🗂',
    title: '多标签页组',
    snippet: '> [!TABS]\n> - npm\n>   ```bash\n>   npm install omniview\n>   ```\n> - pnpm\n>   ```bash\n>   pnpm add omniview\n>   ```\n',
  },
  {
    id: 'steps',
    label: '步骤',
    icon: '1️⃣',
    title: '引导步骤',
    snippet: '> [!STEPS]\n> 1. 准备环境\n> 2. 安装依赖\n> 3. 启动应用\n',
  },
  {
    id: 'compare',
    label: '方案对比',
    icon: '⚖️',
    title: '方案对比',
    snippet: '> [!COMPARE]\n> |方案|优点|缺点|\n> |---|---|---|\n',
  },
  {
    id: 'timeline',
    label: '时间线',
    icon: '🕒',
    title: '时间线',
    snippet: '> [!TIMELINE]\n> - 2027-01-01 项目启动\n',
  },
  {
    id: 'echarts',
    label: 'ECharts',
    icon: '📈',
    title: 'ECharts 饼图',
    snippet: '```echarts\n{\n  "chart-echarts-pie": true,\n  "series": [{ "type": "pie", "data": [{ "name": "完成", "value": 70 }] }]\n}\n```\n',
  },
  {
    id: 'markmap',
    label: '思维导图',
    icon: '🧠',
    title: 'Markmap 思维导图',
    snippet: '```markmap\n# 项目\n## 模块 A\n## 模块 B\n```\n',
  },
  {
    id: 'dot',
    label: 'Graphviz',
    icon: '🕸️',
    title: 'Graphviz DOT',
    snippet: '```dot\ndigraph G { A -> B }\n```\n',
  },
  {
    id: 'plantuml',
    label: 'PlantUML',
    icon: '🌱',
    title: 'PlantUML 架构图',
    snippet: '```plantuml\n@startuml\nA -> B\n@enduml\n```\n',
  },
  {
    id: 'svg',
    label: 'SVG',
    icon: '🎨',
    title: 'SVG 矢量图',
    snippet: '```svg\n<svg xmlns="http://www.w3.org/2000/svg\" width="200\" height="100\"><rect width=\"200\" height=\"100\" fill=\"#2563eb\"/></svg>\n```\n',
  },
  {
    id: 'katex',
    label: '公式',
    icon: '∑',
    title: 'KaTeX 数学公式',
    snippet: '```chart-katex\nf(x) = x^2\n```\n',
  },
  {
    id: 'metrics',
    label: '指标',
    icon: '📊',
    title: '指标网格',
    snippet: '> [!METRICS]\n> - 完成率: 100%\n',
  },
  {
    id: 'faq',
    label: 'FAQ',
    icon: '❓',
    title: '折叠问答',
    snippet: '> [!FAQ]\n> ### 常见问题\n> <details><summary>展开回答</summary>回答内容</details>\n',
  },
  {
    id: 'quote',
    label: '引文',
    icon: '💬',
    title: '名人引文',
    snippet: '> [!QUOTE]\n> 简洁是可靠的前提。\n',
  },
  {
    id: 'banner',
    label: '横幅',
    icon: '📢',
    title: '顶部公告',
    snippet: '> [!BANNER]\n> 欢迎使用 OmniView。\n',
  },
  {
    id: 'cards',
    label: '卡片',
    icon: '▦',
    title: '卡片网格',
    snippet: '> [!CARDS:3]\n> - 卡片一\n> - 卡片二\n> - 卡片三\n',
  },
  {
    id: 'accordion',
    label: '折叠',
    icon: '▾',
    title: '折叠手风琴',
    snippet: '> [!NOTE]-\n> 这是折叠内容。\n',
  },
  {
    id: 'page-break',
    label: '分页',
    icon: '📄',
    title: '打印分页符',
    snippet: '<div class="page-break"></div>\n',
  },
  {
    id: 'mermaid',
    label: '流程图',
    icon: '📊',
    title: 'Mermaid 流程图',
    snippet: '```mermaid\nflowchart TD\n  A[开始] --> B[处理]\n  B --> C[完成]\n```\n\n```mermaid\nsequenceDiagram\n  A->>B: 发起请求\n```\n',
  },
  {
    id: 'eventstorming',
    label: '事件风暴',
    icon: '⚡',
    title: 'DDD 事件风暴',
    snippet: '```eventstorming\ntitle: 核心业务事件\nphases:\n  - 订单已创建\n```\n',
  },
  {
    id: 'contextmap',
    label: '上下文映射',
    icon: '🗺️',
    title: 'DDD 限界上下文映射',
    snippet: '```contextmap\ncontextA: 订单上下文\ncontextB: 支付上下文\nrelationship: customer-supplier\n```\n',
  },
  {
    id: 'ddd-link',
    label: 'DDD 模型',
    icon: '🔗',
    title: '外部 DDD 模型',
    snippet: '[领域模型](./model.ddd)\n',
  },
  {
    id: 'domainstory',
    label: '领域故事',
    icon: '👥',
    title: 'DDD 领域故事图',
    snippet: '```domainstory\ntitle: 业务协作流程\nactors:\n  - 客户 [person]\n  - 订单系统 [system]\nactivities:\n  1. 客户 -> 提交订单 -> 购物清单 [document] -> 订单系统\n```\n',
  },
];

export const MarkdownQuickInserter: React.FC<MarkdownQuickInserterProps> = ({
  caretLeft,
  caretTop,
  isVisible,
  onInsert,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  if (!isVisible) return null;

  // 限制浮动按钮与面板不会超出容器边界
  const posLeft = Math.max(16, Math.min(caretLeft + 12, window.innerWidth - 320));
  const posTop = Math.max(8, caretTop + 24);

  return (
    <div
      className="absolute z-30 transition-all duration-150 ease-out select-none"
      style={{
        left: `${posLeft}px`,
        top: `${posTop}px`,
      }}
    >
      <div className="flex items-center gap-1.5 p-1 rounded-lg bg-[var(--ov-bg-surface,#1e293b)] border border-[var(--ov-border,#334155)] shadow-xl backdrop-blur-md text-[var(--ov-text,#f8fafc)] text-xs">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center gap-1 px-2 py-1 rounded bg-[var(--ov-accent,#0284c7)] hover:brightness-110 text-white font-medium text-xs transition"
          title="快速插入 Markdown 特性"
        >
          <span>＋</span>
          <span>插入</span>
        </button>

        {isOpen && (
          <div className="flex items-center gap-1 pl-1 border-l border-[var(--ov-border,#334155)]">
            {SNIPPETS.map((snip) => (
              <button
                key={snip.id}
                type="button"
                onClick={() => {
                  onInsert(snip.snippet);
                  setIsOpen(false);
                }}
                className="flex items-center gap-1 px-2 py-1 rounded hover:bg-[var(--ov-bg-hover,#334155)] text-[var(--ov-text,#e2e8f0)] hover:text-white transition"
                title={snip.title}
              >
                <span>{snip.icon}</span>
                <span>{snip.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
