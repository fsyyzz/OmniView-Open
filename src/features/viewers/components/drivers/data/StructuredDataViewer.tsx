import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  Network,
  Table as TableIcon,
  Code,
  FolderTree,
  GitBranch,
  Shield,
  ShieldAlert,
  ArrowRightLeft,
  Copy,
  Check,
  Search,
  Download,
  AlertTriangle,
  Info,
  Layers,
  FileCode,
  Sparkles,
  ExternalLink,
  Settings,
  Keyboard,
} from 'lucide-react';
import { dump as dumpYaml } from 'js-yaml';
import {
  parseStructuredData,
  detectArrayOfObjects,
  objectToMarkmapMarkdown,
  detectDockerComposeTopology,
  StructuredFormat,
} from './structuredDataUtils';
import { JsonTreeView } from './JsonTreeView';
import { FormatConverterModal } from './FormatConverterModal';
import { MarkmapViewer } from '../MarkmapViewer';
import { TableBlock, TableHeaderItem, TableRowItem } from '../markdown/TableBlock';
import { tableToMarkdown } from '../markdown/tableUtils';
import { Locale, t } from '../../../../../shared/lib/i18n';
import { ThemeId, DensityMode } from '../../../../../shared/types';
import { useContainerWidth } from '../../../hooks/useContainerWidth';
import Prism from 'prismjs';
import mermaid from 'mermaid';
import { getMermaidConfig } from '../../../../../shared/lib/mermaidConfig';

interface StructuredDataViewerProps {
  content: string;
  extension?: string;
  fileName?: string;
  locale?: Locale;
  theme?: ThemeId;
  isDarkTheme?: boolean;
  density?: DensityMode;
  onContentChange?: (newContent: string) => void;
  onOpenInEditor?: () => void;
  onOpenSettings?: () => void;
  onOpenShortcuts?: () => void;
}

type DataViewMode = 'tree' | 'mindmap' | 'table' | 'topology' | 'code';

export const StructuredDataViewer: React.FC<StructuredDataViewerProps> = ({
  content,
  extension = 'json',
  fileName = 'data.json',
  locale = 'zh-CN',
  theme = 'dark',
  isDarkTheme = true,
  density = 'standard',
  onContentChange,
  onOpenInEditor,
  onOpenSettings,
  onOpenShortcuts,
}) => {
  const [localRawText, setLocalRawText] = useState(content);
  const [isSynced, setIsSynced] = useState(true);
  const [viewMode, setViewMode] = useState<DataViewMode>('tree');
  const [maskSecrets, setMaskSecrets] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isConverterOpen, setIsConverterOpen] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [topologySvg, setTopologySvg] = useState<string | null>(null);

  const [headerRef, headerWidth] = useContainerWidth<HTMLDivElement>(800);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipNextExternalSync = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Ctrl+F / Cmd+F 快捷聚焦结构感知搜索框
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        if (viewMode === 'tree') {
          e.preventDefault();
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewMode]);

  // 外部 content 变化且非本地编辑时同步
  useEffect(() => {
    if (skipNextExternalSync.current) {
      skipNextExternalSync.current = false;
      return;
    }
    if (content !== localRawText && isSynced) {
      setLocalRawText(content);
    }
  }, [content, isSynced, localRawText]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  // 实时解析结构化数据（响应用户编辑）
  const parseResult = useMemo(() => {
    return parseStructuredData(localRawText, extension);
  }, [localRawText, extension]);

  const parsedData = parseResult.data;

  // 1. 同构数组探测 (Table 视图)
  const arrayDetection = useMemo(() => {
    if (!parseResult.success || !parsedData) {
      return { detected: false, path: '', headers: [], rows: [] };
    }
    return detectArrayOfObjects(parsedData);
  }, [parseResult, parsedData]);

  // 将探测到的同构数组转换为 TableBlock 格式
  const tableData = useMemo(() => {
    if (!arrayDetection.detected) return null;
    const header: TableHeaderItem[] = arrayDetection.headers.map((h) => ({
      text: h,
    }));
    const rows: TableRowItem[] = arrayDetection.rows.map((row) => ({
      cells: arrayDetection.headers.map((h) => {
        const val = row[h];
        let cellText = '';
        if (val !== undefined && val !== null) {
          cellText = typeof val === 'object' ? JSON.stringify(val) : String(val);
        }
        return { text: cellText };
      }),
    }));
    return { header, rows };
  }, [arrayDetection]);

  const tableRawMarkdown = useMemo(() => {
    if (!tableData) return '';
    return tableToMarkdown(
      tableData.header.map((h) => h.text),
      tableData.rows.map((r) => r.cells.map((c) => c.text))
    );
  }, [tableData]);

  // 2. 思维导图 Markmap 投影 Markdown 文本
  const markmapMarkdown = useMemo(() => {
    if (!parseResult.success || !parsedData) return `# ${fileName}\n- *(解析错误)*`;
    return objectToMarkmapMarkdown(parsedData, fileName);
  }, [parseResult, parsedData, fileName]);

  // 3. Docker / 微服务架构拓扑探测
  const topologyMermaid = useMemo(() => {
    if (!parseResult.success || !parsedData) return null;
    return detectDockerComposeTopology(parsedData);
  }, [parseResult, parsedData]);

  // 异步渲染拓扑 SVG
  useEffect(() => {
    if (topologyMermaid && viewMode === 'topology') {
      let isMounted = true;
      const renderTopology = async () => {
        try {
          mermaid.initialize(getMermaidConfig(theme || (isDarkTheme ? 'dark' : 'light')));
          const id = `topology-${Math.random().toString(36).slice(2, 9)}`;
          const { svg } = await mermaid.render(id, topologyMermaid);
          if (isMounted) {
            setTopologySvg(svg);
          }
        } catch (err) {
          console.warn('Topology render warning:', err);
        }
      };
      renderTopology();
      return () => {
        isMounted = false;
      };
    }
  }, [topologyMermaid, viewMode, isDarkTheme, theme]);

  const handleCopySource = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(localRawText);
      setIsCopied(true);
      setCopyFailed(false);
      setTimeout(() => setIsCopied(false), 2000);
    } catch (error) {
      console.error('[OmniView Structured Data] Failed to copy source:', error);
      setIsCopied(false);
      setCopyFailed(true);
      setTimeout(() => setCopyFailed(false), 2500);
    }
  }, [localRawText]);

  const handleCodeChange = useCallback((newText: string) => {
    setLocalRawText(newText);
    setIsSynced(false);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      skipNextExternalSync.current = true;
      onContentChange?.(newText);
      setIsSynced(true);
    }, 350);
  }, [onContentChange]);

  const handleFormatCode = useCallback(() => {
    if (!parseResult.success || !parseResult.data) return;
    try {
      let formatted = localRawText;
      if (parseResult.format === 'json') {
        formatted = JSON.stringify(parseResult.data, null, 2);
      } else if (parseResult.format === 'yaml') {
        formatted = dumpYaml(parseResult.data, { indent: 2 });
      }
      if (formatted !== localRawText) {
        handleCodeChange(formatted);
      }
    } catch {
      // ignore format error
    }
  }, [parseResult, localRawText, handleCodeChange]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const textarea = textareaRef.current;
    if (!textarea || e.key !== 'Tab') return;
    e.preventDefault();
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const updated = localRawText.substring(0, start) + '  ' + localRawText.substring(end);
    handleCodeChange(updated);
    setTimeout(() => {
      textarea.setSelectionRange(start + 2, start + 2);
    }, 0);
  }, [localRawText, handleCodeChange]);

  const lineCount = Math.max(1, localRawText.split('\n').length);
  const charCount = localRawText.length;

  const showModeLabels = headerWidth >= 780;
  const showSearch = headerWidth >= 480 || Boolean(searchQuery);
  const showEditorText = headerWidth >= 620;
  const showConverterText = headerWidth >= 540;
  const showMaskText = headerWidth >= 460;
  const showCopyText = headerWidth >= 400;

  return (
    <div
      id="structured-data-viewer"
      style={{
        backgroundColor: 'var(--ov-bg)',
        color: 'var(--ov-text)',
      }}
      className="h-full w-full flex flex-col font-sans text-xs select-text overflow-hidden"
    >
      {/* 顶部主工作台控制工具栏 */}
      <div
        ref={headerRef}
        style={{
          backgroundColor: 'var(--ov-surface-header)',
          borderBottomColor: 'var(--ov-border)',
          color: 'var(--ov-text)',
        }}
        className="flex items-center justify-between px-3 py-1.5 border-b text-xs shrink-0 select-none gap-2 min-w-0"
      >
        {/* 左侧：文件基本元信息与视图模式切换器 */}
        <div className="flex items-center gap-2 overflow-x-auto min-w-0 flex-1 mr-1">
          <div className="flex items-center gap-1.5 mr-1 shrink-0 min-w-0">
            <FileCode className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span className="font-semibold truncate max-w-[120px] sm:max-w-[180px]" style={{ color: 'var(--ov-text)' }} title={fileName}>{fileName}</span>
            <span
              style={{
                backgroundColor: 'var(--ov-surface)',
                borderColor: 'var(--ov-border)',
                color: 'var(--ov-accent)',
              }}
              className="text-[10px] px-1.5 py-0.2 rounded border font-mono uppercase shrink-0"
            >
              {extension}
            </span>
          </div>

          <div style={{ backgroundColor: 'var(--ov-border)' }} className="h-4 w-px shrink-0" />

          {/* 核心多态视图切换选项卡 */}
          <div
            style={{
              backgroundColor: 'var(--ov-surface)',
              borderColor: 'var(--ov-border)',
            }}
            className="flex items-center p-0.5 rounded-lg border shrink-0 gap-0.5"
          >
            <button
              onClick={() => setViewMode('tree')}
              style={{
                backgroundColor: viewMode === 'tree' ? 'var(--ov-accent, #6366f1)' : 'transparent',
                color: viewMode === 'tree' ? '#ffffff' : 'var(--ov-text-secondary)',
              }}
              className={`flex items-center gap-1 ${showModeLabels ? 'px-2 sm:px-2.5' : 'p-1.5'} py-1 rounded-md text-[11px] font-medium transition cursor-pointer hover:text-[var(--ov-text)]`}
              title="交互式可折叠结构树"
              aria-label="结构树 (Tree)"
            >
              <FolderTree className="w-3 h-3" />
              {showModeLabels && <span>结构树 (Tree)</span>}
            </button>

            <button
              onClick={() => setViewMode('mindmap')}
              style={{
                backgroundColor: viewMode === 'mindmap' ? 'var(--ov-accent, #6366f1)' : 'transparent',
                color: viewMode === 'mindmap' ? '#ffffff' : 'var(--ov-text-secondary)',
              }}
              className={`flex items-center gap-1 ${showModeLabels ? 'px-2 sm:px-2.5' : 'p-1.5'} py-1 rounded-md text-[11px] font-medium transition cursor-pointer hover:text-[var(--ov-text)]`}
              title="无损投影为交互式全景思维导图"
              aria-label="思维导图 (Mindmap)"
            >
              <Network className="w-3 h-3 text-sky-400" />
              {showModeLabels && <span>思维导图 (Mindmap)</span>}
            </button>

            {/* 同构数组下钻视图 (若检测到数组) */}
            {arrayDetection.detected && (
              <button
                onClick={() => setViewMode('table')}
                style={{
                  backgroundColor: viewMode === 'table' ? 'var(--ov-accent, #6366f1)' : 'transparent',
                  color: viewMode === 'table' ? '#ffffff' : 'var(--ov-text-secondary)',
                }}
                className={`flex items-center gap-1 ${showModeLabels ? 'px-2 sm:px-2.5' : 'p-1.5'} py-1 rounded-md text-[11px] font-medium transition cursor-pointer hover:text-[var(--ov-text)]`}
                title={`检测到数组结构 (${arrayDetection.rows.length} 项)，一键切换数据表格与图表`}
                aria-label={`数据表格 (${arrayDetection.rows.length})`}
              >
                <TableIcon className="w-3 h-3 text-emerald-400" />
                {showModeLabels && <span>数据表格 ({arrayDetection.rows.length})</span>}
              </button>
            )}

            {/* Docker 服务拓扑图 (若检测到声明式拓扑) */}
            {topologyMermaid && (
              <button
                onClick={() => setViewMode('topology')}
                style={{
                  backgroundColor: viewMode === 'topology' ? 'var(--ov-accent, #6366f1)' : 'transparent',
                  color: viewMode === 'topology' ? '#ffffff' : 'var(--ov-text-secondary)',
                }}
                className={`flex items-center gap-1 ${showModeLabels ? 'px-2 sm:px-2.5' : 'p-1.5'} py-1 rounded-md text-[11px] font-medium transition cursor-pointer hover:text-[var(--ov-text)]`}
                title="检测到声明式微服务配置，自动生成依赖与网络架构拓扑图"
                aria-label="服务拓扑 (Topology)"
              >
                <GitBranch className="w-3 h-3 text-purple-400" />
                {showModeLabels && <span>服务拓扑 (Topology)</span>}
              </button>
            )}

            <button
              onClick={() => setViewMode('code')}
              style={{
                backgroundColor: viewMode === 'code' ? 'var(--ov-accent, #6366f1)' : 'transparent',
                color: viewMode === 'code' ? '#ffffff' : 'var(--ov-text-secondary)',
              }}
              className={`flex items-center gap-1 ${showModeLabels ? 'px-2 sm:px-2.5' : 'p-1.5'} py-1 rounded-md text-[11px] font-medium transition cursor-pointer hover:text-[var(--ov-text)]`}
              title="原始文本高亮与编辑"
              aria-label="代码文本 (Code)"
            >
              <Code className="w-3 h-3" />
              {showModeLabels && <span>代码文本 (Code)</span>}
            </button>
          </div>
        </div>

        {/* 右侧功能动作区：脱敏开关、跨格式互转、搜索框与源码复制 */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* 结构感知检索框 (仅树模式展示) */}
          {showSearch && viewMode === 'tree' && (
            <div className="relative flex items-center">
              <Search className="w-3 h-3 absolute left-2 pointer-events-none" style={{ color: 'var(--ov-text-muted)' }} />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="搜索 Key 或 Value (Ctrl+F)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  backgroundColor: 'var(--ov-surface)',
                  borderColor: 'var(--ov-border)',
                  color: 'var(--ov-text)',
                }}
                className="w-32 sm:w-44 pl-6 pr-2 py-0.8 border rounded-md text-[11px] outline-none transition focus:border-[var(--ov-accent)]"
              />
            </div>
          )}

          {/* 敏感信息脱敏防护开关 (Secret Masking) */}
          <button
            onClick={() => setMaskSecrets(!maskSecrets)}
            style={{
              backgroundColor: maskSecrets ? 'rgba(225, 29, 72, 0.15)' : 'var(--ov-surface)',
              borderColor: maskSecrets ? 'rgba(225, 29, 72, 0.4)' : 'var(--ov-border)',
              color: maskSecrets ? '#f43f5e' : 'var(--ov-text-secondary)',
            }}
            className={`flex items-center gap-1 ${showMaskText ? 'px-2.5' : 'p-1.5'} py-1 rounded-md text-[11px] font-medium transition cursor-pointer border hover:text-[var(--ov-text)]`}
            title={maskSecrets ? '敏感密钥保护中 (已遮罩密码/Token)，点击解除' : '已显示明文，点击开启敏感信息遮罩'}
            aria-label={maskSecrets ? '脱敏防护' : '明文模式'}
          >
            {maskSecrets ? <Shield className="w-3 h-3 text-rose-400" /> : <ShieldAlert className="w-3 h-3" />}
            {showMaskText && <span>{maskSecrets ? '脱敏防护' : '明文模式'}</span>}
          </button>

          {/* 跨格式无损互转工作台入口 */}
          {parseResult.success && (
            <button
              onClick={() => setIsConverterOpen(true)}
              style={{
                backgroundColor: 'var(--ov-surface)',
                borderColor: 'var(--ov-border)',
                color: 'var(--ov-text)',
              }}
              className={`flex items-center gap-1 ${showConverterText ? 'px-2.5' : 'p-1.5'} py-1 rounded-md border text-[11px] font-medium transition cursor-pointer hover:border-[var(--ov-accent)] hover:text-[var(--ov-accent)]`}
              title="JSON ⇄ YAML ⇄ TOML ⇄ XML 实时本地转换"
              aria-label="格式互转"
            >
              <ArrowRightLeft className="w-3 h-3 text-indigo-400" />
              {showConverterText && <span>格式互转</span>}
            </button>
          )}

          {/* 一键复制源码 */}
          <button
            onClick={handleCopySource}
            style={{
              backgroundColor: 'var(--ov-surface)',
              borderColor: 'var(--ov-border)',
              color: 'var(--ov-text)',
            }}
            className={`flex items-center gap-1 ${showCopyText ? 'px-2' : 'p-1.5'} py-1 rounded-md border text-[11px] transition cursor-pointer hover:border-[var(--ov-accent)]`}
            title={copyFailed ? '复制失败，请检查剪贴板权限' : '复制原始源码'}
            aria-label={copyFailed ? '复制失败，请检查剪贴板权限' : '复制'}
          >
            {isCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            {showCopyText && <span>{copyFailed ? '复制失败' : isCopied ? '已复制' : '复制'}</span>}
          </button>

          {/* 在 VS Code 原生编辑器中打开 */}
          {onOpenInEditor && (
            <button
              type="button"
              id="btn-open-in-native-editor"
              onClick={onOpenInEditor}
              style={{
                backgroundColor: 'var(--ov-surface)',
                borderColor: 'var(--ov-border)',
                color: 'var(--ov-text)',
              }}
              className={`flex items-center gap-1 ${showEditorText ? 'px-2.5' : 'p-1.5'} py-1 rounded-md border text-[11px] font-medium transition cursor-pointer hover:border-sky-500 hover:text-sky-400`}
              title="在 VS Code 原生文本编辑器中并排编辑"
              aria-label="在编辑器中打开"
            >
              <ExternalLink className="w-3 h-3 text-sky-400" />
              {showEditorText && <span>在编辑器中打开</span>}
            </button>
          )}

          {onOpenSettings && (
            <button
              type="button"
              id="btn-structured-settings"
              onClick={onOpenSettings}
              style={{
                backgroundColor: 'var(--ov-surface)',
                borderColor: 'var(--ov-border)',
                color: 'var(--ov-text-secondary)',
              }}
              className="p-1.5 rounded-md border text-[11px] transition cursor-pointer hover:bg-[var(--ov-surface-hover)] hover:text-[var(--ov-text)] shrink-0"
              title="外观主题与全局设置"
              aria-label="设置"
            >
              <Settings className="w-3 h-3 shrink-0" />
            </button>
          )}

          {onOpenShortcuts && (
            <button
              type="button"
              id="btn-structured-shortcuts"
              onClick={onOpenShortcuts}
              style={{
                backgroundColor: 'var(--ov-surface)',
                borderColor: 'var(--ov-border)',
                color: 'var(--ov-text-secondary)',
              }}
              className="p-1.5 rounded-md border text-[11px] transition cursor-pointer hover:bg-[var(--ov-surface-hover)] hover:text-[var(--ov-text)] shrink-0"
              title="快捷键与使用指南 (Ctrl+?)"
              aria-label="快捷键指南"
            >
              <Keyboard className="w-3 h-3 text-blue-400 shrink-0" />
            </button>
          )}
        </div>
      </div>

      {/* 语法解析异常提示横幅 (若解析失败) */}
      {!parseResult.success && (
        <div className="flex items-center justify-between px-4 py-2 bg-amber-950/60 border-b border-amber-800/80 text-amber-200 text-xs shrink-0">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>结构化语法解析异常: {parseResult.error}，已自动切入代码源码模式。</span>
          </div>
          <button
            onClick={() => setViewMode('code')}
            className="px-2 py-0.5 rounded bg-amber-900/60 hover:bg-amber-800 text-amber-100 font-medium transition"
          >
            查看源码
          </button>
        </div>
      )}

      {/* 主视窗多态渲染区域 */}
      <div id="structured-data-body" className="flex-1 min-h-0 relative overflow-hidden flex flex-col">
        {/* 1. 结构折叠树 (Tree) */}
        {viewMode === 'tree' && parseResult.success && (
          <JsonTreeView
            data={parsedData}
            maskSecrets={maskSecrets}
            searchQuery={searchQuery}
            locale={locale}
          />
        )}

        {/* 2. 全景思维导图投影 (Mindmap) */}
        {viewMode === 'mindmap' && (
          <div className="h-full w-full relative">
            <MarkmapViewer
              content={markmapMarkdown}
              fileName={`${fileName}.markmap`}
              isDarkTheme={isDarkTheme}
              theme={theme}
              density={density}
              locale={locale}
            />
          </div>
        )}

        {/* 3. 数据表格下钻 (Table) */}
        {viewMode === 'table' && tableData && (
          <div
            className="h-full w-full overflow-auto p-4 bg-slate-950"
            style={{ fontSize: 'var(--ov-font-size, 15px)' }}
          >
            <div className="mb-3 flex items-center justify-between bg-slate-900/80 px-3 py-2 rounded-lg border border-slate-800">
              <div className="flex items-center gap-2">
                <TableIcon className="w-4 h-4 text-emerald-400" />
                <span className="font-semibold text-slate-200">
                  同构数组智能投影 ({arrayDetection.path})
                </span>
                <span className="text-[11px] text-slate-500">
                  共 {arrayDetection.rows.length} 项数据，已激活多态列排序、全文检索与微图表转换
                </span>
              </div>
            </div>
            <TableBlock
              id={`structured-table-${fileName}`}
              header={tableData.header}
              rows={tableData.rows}
              rawMarkdown={tableRawMarkdown}
              locale={locale}
            />
          </div>
        )}

        {/* 4. 微服务架构拓扑 (Topology) */}
        {viewMode === 'topology' && (
          <div className="h-full w-full flex flex-col items-center justify-center p-6 bg-slate-950 overflow-auto">
            <div className="mb-4 text-center">
              <h4 className="text-sm font-semibold text-slate-200 flex items-center justify-center gap-1.5">
                <GitBranch className="w-4 h-4 text-purple-400" />
                <span>微服务与容器网络拓扑全景图</span>
              </h4>
              <p className="text-xs text-slate-400 mt-1">
                根据声明式服务的 <code>depends_on</code>、<code>ports</code> 与关联链路自动推导生成
              </p>
            </div>
            {topologySvg ? (
              <div
                className="max-w-4xl w-full p-4 rounded-xl bg-slate-900/80 border border-slate-800 flex justify-center shadow-xl"
                dangerouslySetInnerHTML={{ __html: topologySvg }}
              />
            ) : (
              <div className="text-slate-500 flex items-center gap-2">
                <div className="w-4 h-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                <span>正在编译渲染拓扑关系...</span>
              </div>
            )}
          </div>
        )}

        {/* 5. 源码文本编辑模式 (Code) */}
        {(viewMode === 'code' || !parseResult.success) && (
          <div className="h-full w-full flex flex-col bg-slate-950 font-mono text-xs text-slate-300 overflow-hidden">
            {/* 编辑器顶部辅助栏 */}
            <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900 border-b border-slate-800 text-[11px] text-slate-400 shrink-0 select-none">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-indigo-300 flex items-center gap-1">
                  <FileCode className="w-3.5 h-3.5" />
                  源码编辑模式
                </span>
                <span className="text-slate-600">|</span>
                <span>{lineCount} 行 · {charCount} 字符</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded border ${
                    isSynced ? 'border-emerald-800 text-emerald-400' : 'border-amber-800 text-amber-300'
                  }`}
                >
                  {isSynced ? '已同步' : '编辑中…'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {parseResult.success && ['json', 'yaml'].includes(parseResult.format) && (
                  <button
                    type="button"
                    onClick={handleFormatCode}
                    className="flex items-center gap-1 px-2 py-0.5 bg-slate-800 hover:bg-slate-750 text-slate-200 rounded border border-slate-700 transition"
                    title="一键美化排版"
                  >
                    <Sparkles className="w-3 h-3 text-amber-400" />
                    <span>美化排版</span>
                  </button>
                )}
                <span className="text-slate-500 hidden sm:inline">Tab 缩进</span>
              </div>
            </div>

            {/* 语法解析错误警告条 */}
            {!parseResult.success && (
              <div className="px-3 py-1.5 bg-rose-950/80 border-b border-rose-800/60 text-rose-300 flex items-center gap-2 shrink-0">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                <span className="truncate">语法错误: {parseResult.error || '无法解析此结构化数据，请检查语法'}</span>
              </div>
            )}

            {/* 可编辑源码区域 */}
            <div className="flex-1 min-h-0 flex relative bg-slate-950">
              <textarea
                ref={textareaRef}
                value={localRawText}
                onChange={(e) => handleCodeChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={`请输入合法的 ${extension.toUpperCase()} 数据...`}
                className="flex-1 h-full w-full p-4 bg-transparent resize-none outline-none font-mono leading-relaxed text-slate-200 selection:bg-indigo-600/40"
                style={{ fontSize: 'calc(var(--ov-font-size, 15px) * 0.88)' }}
                spellCheck={false}
              />
            </div>
          </div>
        )}
      </div>

      {/* 跨格式无损互转工作台弹层 */}
      {parseResult.success && (
        <FormatConverterModal
          isOpen={isConverterOpen}
          onClose={() => setIsConverterOpen(false)}
          data={parsedData}
          currentFormat={parseResult.format}
          fileName={fileName}
          locale={locale}
        />
      )}
    </div>
  );
};
