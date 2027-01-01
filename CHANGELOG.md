# Changelog

本文件记录 OmniView 对用户与贡献者可见的变更，格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

> [!BANNER] OmniView 版本更新大厅 (Release Center)
> OmniView 致力于提供极速、安全、全主题像素级融合的多格式文档与图表渲染体验。
> 在 OmniView 中预览本文档时，您将体验到**现代交互式折叠手风琴、对比卡片与高光 Alert** 的富媒体排版。

---

## [1.5.1] - 2027-01-01

> [!TIP] v1.5.1 打包兼容性修复
> 将 `@types/vscode` 固定到 `1.85.0`，与扩展声明的最低 VS Code 版本 `^1.85.0` 对齐，修复 VSIX 打包门禁因类型版本高于引擎版本而失败的问题。

## [1.5.0] - 2027-01-01

> [!TIP] v1.5.0 依赖升级与迁移
> **依赖升级与 Markmap 1.x 迁移**：
> 1. **更新核心工具链与渲染依赖**：升级 React、TypeScript、Vite、Mermaid、PDF.js、Marked 等依赖到当前稳定版；Node.js 最低版本调整为 `22.13.0`。
> 2. **迁移 Markmap 1.x**：以 `@markmap/parse` 和 `@markmap/view` 替换旧版 Markmap 包，适配结构化节点解析、渲染、搜索与缩放交互。
> 3. **同步项目文档与示例**：更新依赖版本、安装说明和测试数量，修复示例资源与 OKF 跨文件链接。
> 4. **回归验证**：105 个自动化测试文件通过，类型检查、文档门禁与插件构建通过。

## [1.4.61] - 2027-01-01

> [!TIP] v1.4.61 修复与体验补强
> **补齐 Markdown 快速插入模板、PPTX 损坏文稿告警与 Excalidraw 克隆关系修复**：
> 1. **Markdown Quick Inserter 模板补齐 (`MarkdownQuickInserter.tsx`)**：
>    - 增加 GitHub Alert 五类语义模板，以及步骤、对比、时间线、图表、DDD、指标卡片和打印分页等常用片段。
> 2. **PPTX 与工作台健壮性修复 (`PptxViewer.tsx`, `WorkbenchHeader.tsx`)**：
>    - 解析失败时以可访问告警呈现错误；显式无效内容切换到内置兜底文稿时显示降级提示；
>    - 修正目录导入文件输入属性的 TypeScript 类型声明。
> 3. **Excalidraw 复制关系修复 (`excalidrawStudioEngine.ts`)**：
>    - 克隆图元时重映射副本内部箭头绑定并生成独立分组 ID，同时保留指向未克隆图元的绑定。
> 4. **回归测试补强**：
>    - 覆盖克隆箭头/分组关系，并提高 PPTX UI 测试在并发运行下的异步等待稳定性；105 个测试套件全部通过。

## [1.4.60] - 2026-12-20

> [!TIP] v1.4.60 核心优化亮点
> **Markdown 块删除免二次确认与打印/导出大图智能比例适配全面优化**：
> 1. **Markdown 块删除即刻生效 (`MarkdownBlockActionBar.tsx`)**：
>    - 移除删除操作后的二次确认状态与确认浮窗，点击「删除」按钮立即执行删除并自动收起「更多」菜单；
>    - 继续保留底部非阻塞「撤销删除 (Undo)」提示条作为误删安全兜底，同时在按钮悬浮提示中注明支持撤销。
> 2. **PDF 打印、HTML 导出与 Word (`.doc`) 大图尺寸智能等比适配 (`src/index.css`, `exportEngine.ts`)**：
>    - 双份 `@media print` 与便携 HTML 导出清理管线统一复位 `.markdown-diagram`、`.diagram-canvas`、`.diagram-canvas-inner` 及内层缩放 `transform`，清除屏幕预览限高 (`max-height`) 与溢出裁剪 (`overflow`)，并施加 `max-height: 245mm`、`width: auto`、`height: auto`、`object-fit: contain` 等比打印约束；
>    - `convertSvgElementToPngBase64` 与 `measureSvgLogicalDimensions` 改为优先采信 SVG 内在 `viewBox` 与显式像素属性（回退至屏幕矩形），避免受限或缩放预览盒扭曲导出图像，并将极小图放大改为等比缩放；
>    - `calculateWordImageDimensions` 在首选宽高均与原始比例偏差超过 10% 时以 `widthPx` 为锚点重算等比高度，便携 HTML 同步将 `.markdown-diagram` 调整为 `display: block` 避免 Flex 挤压。
> 3. **自动化回归测试补强 (`tests/test-markdown-block-editor.mjs`, `tests/test-doc-image-export.mjs`, `tests/test-markdown-print-export.mjs`)**：
>    - 更新块删除交互测试并新增首选宽高失真校正、`viewBox` 优先级、便携 HTML 缩放/限高复位及打印 CSS 断言，全部 104 项测试套件 100% 通过。

---

## [1.4.59] - 2026-12-20

> [!TIP] v1.4.59 核心修复亮点
> **彻底修复外部挂载图表在打印 PDF、导出 HTML 及导出 Word (`.doc`) 时角标泄漏与图形缺失的问题**：
> 1. **全链路剥离外部挂载角标与交互控件 (`ExternalBadgePill.tsx`, `DiagramCompactTrigger.tsx`, `exportEngine.ts`, `src/index.css`)**：
>    - 为 `.ov-external-badge-wrapper`、`.ov-external-diagram-badge-pill` 及 `.diagram-compact-trigger` 补齐 `no-print` 与 `data-clipboard-ignore` 标记；
>    - 在 `cleanInteractiveElements` 清理选择器及双份 `@media print`（含便携 HTML 打印样式）中统一采用 `display: none !important;` 彻底移除外部挂载角标、剪贴板忽略浮层与懒加载占位符，防止打印 PDF 或导出 HTML/Word 时残留「外部挂载文件」文字标记。
> 2. **Word (`.doc`) 外挂图元映射防错位与多引擎光栅化增强 (`exportEngine.ts`, `copyImageHelper.ts`, `PlantUmlBlock.tsx`)**：
>    - 在 `cleanInteractiveElements` 移除工具栏/按钮图标之前通过 `WeakMap` 建立真实 DOM 与克隆节点的 1:1 映射，根除 `liveSvgs` / `liveCanvases` / `liveImgs` 索引偏移导致图表错位的问题；
>    - 修复 `ensureSvgExplicitDimensions` 仅更新根 `<svg>` 标签并剔除百分比宽高限制（解决自适应 SVG 被 `stroke-width` 或子元素误判的问题），补充 Markmap `viewBox` 与亮色变量固化、UTF-8 SVG DataURI 解码及 PlantUML 自定义服务 `/svg/` → `/png/` 降级与 `eagerLoad` 预加载。
> 3. **异步图表就绪等待与外挂手绘白板解析修复 (`useDocumentExport.ts`, `ExcalidrawBlock.tsx`, `WorkbenchHeader.tsx`, `PluginDocumentView.tsx`, `useMarkdownAstPipeline.ts`)**：
>    - 将固定 `120ms` 等待替换为 `waitForExportReadiness`，等待懒挂载块、旋转加载态、Excalidraw 待渲染占位、Markmap 展开动画及图表图片全部就绪后再生成导出文档；
>    - 顶部工作台打印按钮通过 `ov-request-print` 事件委托至 `PluginDocumentView` 复用预挂载管线，并补齐 `useMarkdownAstPipeline` 中 `excalidraw` 围栏块解析分支（使外部挂载的 `.excalidraw` 文件正常渲染为图表而非纯代码块）。
> 4. **自动化回归测试补强 (`tests/test-doc-image-export.mjs`, `tests/test-markdown-print-export.mjs`)**：
>    - 新增角标剥离、自适应 SVG 尺寸固化、`WeakMap` 映射防错位、异步就绪等待、顶部打印事件委托及 `excalidraw` 解析回归断言，全部 104 项测试套件 100% 通过。

---

## [1.4.58] - 2026-12-20

> [!TIP] v1.4.58 核心修复亮点
> **Markdown 段落悬浮操作栏垂直左槽重构（绝不遮挡正文）与底部状态栏字数/阅读时间精确统计全面上线**：
> 1. **Markdown 块级悬浮操作栏垂直左槽重构 (`MarkdownBlockActionBar.tsx`, `MarkdownViewer.tsx`, `src/index.css`)**：
>    - 将段落与块级元素悬浮操作条由正文左上角内嵌横向排列重构为**垂直紧凑图标栏 (`layout="vertical"`)**，并以 `right: 100%`（`position="left-gutter"`）锚定至正文最左侧留白槽之外，搭配 `6px` 隐形悬浮过渡桥防止鼠标移入按钮时闪烁消失；
>    - 展开「更多」（上方/下方插入、克隆、上移、下移、删除）时沿左侧垂直向下舒展，进入删除确认态时保持垂直栏挂载并在旁侧锚定确认浮窗不断裂；同步保障 `compact` 紧凑模式、`full` 全宽模式与 `< 700px` 窄屏至少保留 `38px` 左侧留白槽，彻底杜绝遮挡或裁切正文。
> 2. **Markdown 底部状态栏字数与阅读时间精确统计 (`markdownAst.ts`, `DocStatusBar.tsx`, `PluginDocumentView.tsx`)**：
>    - 新增 `computeMarkdownStats` 纯函数统计引擎，精准支持中/日/韩 (CJK) 按字计数与英文/数字按词计数（混合文本不粘连），按中文 `400 字/分` + 英文 `250 词/分` 混合估算阅读时间；
>    - 自动剥离 YAML/TOML Frontmatter、HTML 注释/标签、内联 `<svg>/<style>/<script>`、图表/公式围栏块 (`mermaid`/`plantuml`/`echarts`/`svg`/`math` 等)、图片与 Base64 DataURI、链接 URL（保留锚文本）、表格分隔线及 Callout 指令；实时联动 `documentContent` 编辑态更新，空文档或仅元数据文档准确返回 `0 字 / 0 分钟`，悬停底部字数展示中英文与正文字符明细。
> 3. **自动化回归与 Headless DOM 测试覆盖 (`tests/test-markdown-block-editor.mjs`, `tests/test-markdown-word-count.mjs`)**：
>    - 补充基于 `happy-dom` + React 19 的垂直左槽悬浮栏交互测试与多语种/噪声剥离字数统计回归套件。

---

## [1.4.57] - 2026-11-30

> [!TIP] v1.4.57 核心修复亮点
> **彻底修复 Markdown 渲染中代码块内 `#` 注释/示例标题误进入目录大纲的问题**：
> 1. **非正文块精确隔离扫描引擎 (`markdownAst.ts`)**：
>    - 新增 `iterateMarkdownProseLines` 纯函数扫描器，严格按 CommonMark 规范跳过围栏代码块（` ``` ` / `~~~`、0–3 空格缩进、4+ 反引号嵌套围栏及未闭合围栏）、4 空格/Tab 缩进代码块、YAML/TOML Frontmatter、多行 HTML 注释 (`<!-- ... -->`)、`<pre>...</pre>` 块及 `$$ ... $$` 块级公式，并修正 `C#` 等末尾 `#` 被误裁切的问题；
>    - `parseMarkdownHeadings` 全面接入该隔离机制并保留精确 0-based 源码行号，确保侧边栏目录大纲、工具栏章节统计与章节全文复制/源码定位与正文渲染结果 100% 一致。
> 2. **健康度体检豁免与滚动高亮定位加固 (`markdownHealthLinter.ts`, `useScrollHeadingSpy.ts`)**：
>    - `lintMarkdownHealth` 同步接入 `iterateMarkdownProseLines`，消除代码块内示例文本触发误报标题层级跳跃或失效链接告警；
>    - `useScrollHeadingSpy` 过滤 `.markdown-code-block` / `pre` / `.ov-ai-diff-before` 内的标题节点并优先按 `data-source-line` 精准定位跳转。
> 3. **自动化回归测试覆盖 (`tests/test-markdown-outline.mjs`, `tests/test-markdown-health-linter.mjs`)**：
>    - 补充多语言代码块、嵌套围栏、行内反引号、Frontmatter、HTML 注释、`<pre>`、公式块与未闭合围栏的行为级单测。

---

## [1.4.56] - 2026-11-29

> [!TIP] v1.4.56 核心升级亮点
> **Markdown 表格指定行列结构化编辑与源码双向持久化回写全面上线**：
> 1. **任意指定行/列插入、删除与表头重命名 (`tableUtils.ts`, `TableContextMenu.tsx`, `TableBlock.tsx`, `TableLightboxModal.tsx`)**：
>    - 新增纯函数表格矩阵操作集（`insertTableRow`、`insertTableColumn`、`deleteTableRow`、`deleteTableColumn`、`updateTableCell`、`updateTableHeaderCell`、`sanitizeMarkdownTableCell`、`shiftColWidthsAfterInsert` / `shiftColWidthsAfterDelete`），同步维护表头、数据行、列对齐标记 (`aligns`) 与自定义列宽映射；
>    - 在内置表格及全屏灯箱的任意表头或单元格右键菜单（`TableContextMenu`）中新增当前坐标标识（`Header · C#` / `R# · C#`）与「行列编辑」功能区，支持在上方/下方/首行前插入行、在左侧/右侧插入列、重命名表头以及删除当前行/列（自动保留至少 1 列），并随搜索/排序状态自适应保障新行可见；
>    - 可编辑 Markdown 表格底栏新增「+ 加一行」「+ 加一列」快捷按钮并自动聚焦新建单元格/表头以便直接录入，所有变更通过 `onUpdateTableMarkdown` 实时写回 Markdown 源码；只读数据表格（如 `StructuredDataViewer`）保持只读隔离。
> 2. **双语本地化与全链路自动化回归测试 (`i18n.ts`, `tests/test-table-utils.mjs`, `tests/test-table-editing-ui.mjs`)**：
>    - 完整补充中英文 (`zh-CN` / `en-US`) 表格行列编辑词条；新增单元测试与基于 `happy-dom` + React 19 的 Headless DOM 交互回归测试套件。

---

## [1.4.55] - 2026-11-29

> [!TIP] v1.4.55 核心升级亮点
> **Markdown 导出 Word (`.doc`) 排版保真度全面升级：嵌入图片 A4 页宽等比缩放与代码块行号逐行对齐**：
> 1. **Word (`.doc`) 嵌入图片按文档可用宽度智能等比缩放 (`exportEngine.ts`)**：
>    - 新增 `readDataUrlImageDimensions`（支持 PNG / JPEG / GIF / BMP / WebP 二进制文件头同步读取尺寸）与 `calculateWordImageDimensions`，依据 A4 正文可用宽度（`580px` / `435pt`）及引用块、列表、表格单元格等嵌套容器边界精确计算缩放尺寸，并同时写入 HTML `width`/`height` 属性与 `pt` 内联样式，彻底解决 Word / WPS 忽略 `max-width: 100%` 导致大图按原始像素撑爆页面宽度的问题（小图保持原尺寸不放大）。
> 2. **Word (`.doc`) 代码块行号与代码逐行对齐 (`wordCodeTableHelper.ts`, `exportEngine.ts`, `wordClipboardHelper.ts`)**：
>    - 将通用 Word 双列代码表格生成器与 DOM 转换器抽离至零重依赖模块 `wordCodeTableHelper.ts`，并在 `buildWordDocumentHtml` 中调用 `convertCodeBlocksToWordTables` 将带行号槽的 Markdown 代码块转换为 Word 原生双列逐行表格（行号与代码严格绑定于同一 `<tr>`），彻底根除 Word / WPS 不支持 CSS `flex` 导致行号与代码上下分离的现象；
>    - 新增 `preserveWordCodeSpaces` 将前导缩进与连续空格转为 `&nbsp;` 并内联 Prism 语法着色，防止 Word 折叠代码缩进；同时在通用数据表格样式循环中隔离 `[data-word-code-table]`，避免破坏代码块排版。
> 3. **自动化测试与工程门禁验证 (`tests/test-doc-image-export.mjs`)**：
>    - 补全二进制头解析、等比缩放边界、嵌套容器收缩、Canvas/SVG/IMG 导出以及代码块行号逐行对齐端到端测试。

---

## [1.4.53] - 2026-11-21

> [!TIP] v1.4.53 核心升级亮点
> **EPUB 2/3 导航与资源解析深度升级、全书正文高亮搜索、书签/批注工具侧边栏与阅读状态持久化全面交付**：
> 1. **EPUB 3 嵌套导航 (`nav.xhtml`) 与 EPUB 2 NCX 优雅回退 (`epubEngine.ts`)**：
>    - 优先读取 EPUB 3 `nav.xhtml` 结构并保留多级嵌套子目录，当缺失时自动无缝回退解析 EPUB 2 `toc.ncx`；统一将导航路径归一化为 ZIP 规范路径，杜绝相对路径层级错位；
>    - 解析并安全内联章节样式表与包内相对图片/SVG 资源（转换为 Data URL），支持跨章节锚点与脚注互跳。
> 2. **全书正文搜索与上下文定位 (`epubEngine.ts`, `EpubToolsSidebar.tsx`, `EpubViewer.tsx`)**：
>    - 新增 `searchEpubBook` 纯前端全文搜索算法，支持按章节索引提取上下文文本片段，并在阅读视图中快速直达目标章节与锚定高亮。
> 3. **书签、划线高亮与阅读笔记侧栏与状态持久化 (`EpubToolsSidebar.tsx`, `epubSettingsStorage.ts`, `useEpubReader.ts`)**：
>    - 新增独立阅读工具侧边栏，支持按书籍维度管理书签标记、选中文本划线及富文本笔记；
>    - 持久化层增加 `omniview:epub:annotations` 独立存储分区，与 `omniview:epub:progress` 阅读进度实现双轨持久化与断点秒级还原。
> 4. **文档对齐与自动化测试回归 (`docs/*`, `tests/test-epub-engine.mjs`)**：
>    - 同步更新系统架构、驱动矩阵与持久化设计文档；完善全量 13 项 EPUB 引擎、导航、搜索与批注持久化自动化测试。

---

> [!NOTE] 历史版本归档提示
> 为保障发布日志可读性，本文仅保留最近 **10 个版本节**。`v1.4.52` 及更早的历史版本发布说明已归档至 Git 提交历史与 [GitHub Releases](https://github.com/fsyyzz/OmniView/releases)。
