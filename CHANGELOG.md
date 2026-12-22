# Changelog

本文件记录 OmniView 对用户与贡献者可见的变更，格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

> [!BANNER] OmniView 版本更新大厅 (Release Center)
> OmniView 致力于提供极速、安全、全主题像素级融合的多格式文档与图表渲染体验。
> 在 OmniView 中预览本文档时，您将体验到**现代交互式折叠手风琴、对比卡片与高光 Alert** 的富媒体排版。

---

## [1.4.60] - 2026-12-20 (当前最新发布)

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

## [1.4.52] - 2026-11-16

> [!TIP] v1.4.52 核心升级亮点
> **Word (`.docx`) 过分页膨胀治理、第 1 页标题/页眉高保真防丢失修复与 VS Code 离线安装包正式发布**：
> 1. **消除多倍行高 `1.15×` 叠加虚高与幻影 `+12px` 过分页膨胀 (`docxEngine.ts`, `docxPaginationEngine.ts`)**：
>    - 修正 `resolveAutoLineHeightRatio` 仅对单倍行距 (`ratio ≤ 1.05`) 施加 Word `1.15×` 视觉缓冲，多倍行距 (`1.15×` / `1.5×` / `2.0×`) 直映原始倍数（不再错算为 `1.32` / `1.73` / `2.30`）；
>    - 废除分页累加时的固定 `+12px` 幻影间距并改为真实折叠外边距 (`measureChildVerticalMargins`)，将已分页 `<section>` 切分阈值收紧为 `styleHeight + 12px` 亚像素容差，停止因陈旧 `<Pages>` 元数据缩减单页预算，并在切分及顺延重排阶段裁除尾随无意义空段落，彻底杜绝页数虚增与尾随空白页。
> 2. **全链路守卫第 1 页标题、`<w:titlePg/>` 首页页眉与窄面板左侧可见性 (`docxEngine.ts`, `docxPaginationEngine.ts`, `DocxViewer.tsx`)**：
>    - 将注入基线样式降为零特异度 `:where(.docx-rendered-wrapper)` / `:where(.docx-rendered-wrapper) p`，避免覆盖 Word `Title` / `Heading` 样式；`escapedId` 统一转小写精准对齐 `docx-preview` 的 `escapeClassName()` 规则；并在 `spacingQueue` 匹配中拦截跨文本错配；
>    - 强制 `<header>` / `<footer>` 锁定 `flex-shrink: 0` 与页眉负外边距上界钳位；`vAlign="center"` 采用 `safe center` 并在溢出时回退 `flex-start` 防顶出裁切；为 VML `<svg:has(foreignObject)>` 开放可见溢出；按 `data-section-group` 严格隔离跨节溢出顺延，并将 `DocxViewer` 外框 `flex justify-center` 替换为 `mx-auto` 消除 VS Code 窄侧栏左边缘裁切。
> 3. **样例文档刷新、回归测试补强与 VSIX 发布打包 (`scripts/generate-office-samples.mjs`, `tests/test-docx-*.mjs`, `omniview-1.4.52.vsix`)**：
>    - 重建规范化 `examples/docx/omniview-architecture-guide.docx`（含完整 `word/styles.xml` 与 `word/_rels/document.xml.rels`），补充行高、页眉、Title 样式、抗过分页及 `titlePg` UI 回归测试，并完成全量门禁校验与 `omniview-1.4.52.vsix` 构建验收。

---

## [1.4.51] - 2026-11-16

> [!TIP] v1.4.51 核心升级亮点
> **PPTX 矢量多边形几何重塑、页面元素层级结构梳理、多配色/画幅尺寸预设与 Word (`.docx`) 文内目录导航精准跳转全面交付**：
> 1. **PPTX 全系列多边形 SVG 渲染与自定义矢量路径 (`<a:custGeom>`) 全面修复 (`pptxEngine.ts`, `PptxShapeSvg.tsx`, `PptxSlideStage.tsx`)**：
>    - 新增 `buildRegularPolygonPoints`、`buildStarPoints` 与 `<a:avLst><a:gd>` 参数解析 (`shapeAdjusts`)，彻底修复正五边形 (`pentagon`) 误绘为箭头块 (`homePlate`)、6~12 边形/星形/切角矩形/平行四边形/梯形/多向箭头/心形/闪电/云朵等 50+ OOXML 预设几何缺失或形变的问题；
>    - 完整解析 `<a:custGeom><a:pathLst><a:path>`（含 `moveTo` / `lnTo` / `cubicBezTo` / `quadBezTo` / `close`）并修复自定义路径文本框跳过 SVG 绘制的缺陷，全矢量轮廓启用 `vectorEffect="non-scaling-stroke"` 保障无极缩放锐利清晰。
> 2. **页面元素 Z-Order 层级秩序梳理与交互式图层树面板 (`pptxEngine.ts`, `PptxLayerTreePanel.tsx`, `PptxSlideStage.tsx`)**：
>    - 新增 `sortAndAssignSlideLayerHierarchy` 按 **`母版底层 (master)` → `版式装饰层 (layout)` → `全屏画布底板 (backdrop)` → `前景图元层 (foreground)`** 严格分配递增 `zIndex`，并继承保留嵌套 `<p:grpSp>` 组合路径 (`groupPath`) 与变换，舞台启用 `isolation: 'isolate'` 杜绝层级串层遮挡；
>    - 顶栏新增 **「图层 (`Layers`)」** 结构树面板开关，按堆栈倒序直观展示四层结构、多边形中文标签、组合路径与尺寸，点击任意图层节点即可在主舞台高亮聚焦对应图元。
> 3. **PPTX 多维演播配色方案与多画幅尺寸预设 (`pptxStagePresets.ts`, `PptxViewer.tsx`, `PptxGridOverview.tsx`)**：
>    - 顶栏新增 **「配色方案」**（`原色` / `暖纸` / `暗夜` / `深海蓝` / `森系绿` / `紫韵金` 6 种主题预设，含舞台与文本/图形智能对比度自适应）与 **「画幅尺寸」**（`原始比例` / `宽屏 16:9` / `商务 16:10` / `经典 4:3` / `A4 横版` 5 种画幅等比投影 + `75% / 100% / 125% / 150%` 倍率预设）。
> 4. **Word (`.docx`) 文内目录 (TOC) 跳转直达正文与标准固定物理纸张尺寸约束 (`docxEngine.ts`, `docxPaginationEngine.ts`, `DocxViewer.tsx`)**：
>    - 修复 `hasTocClassName` 在 `docx-preview` 下划线类名（如 `docx-rendered-wrapper_TOC1` / `TOCHeading`）下失效导致左侧大纲误绑定到第 1 页文内「目录」的缺陷，点击左侧大纲或文内目录均直达正文真实章节；
>    - 新增 `resolveStandardPageDimensions`、`applyStandardSheetGeometry` 与实时溢出顺延重排 (`rebalanceOverflowingSheets`)，强制每一张 `.docx-paged-sheet` 严格锁定标准物理宽高（默认 A4 `794px × 1123px`），彻底消除少内容页面变矮/变窄或密内容页面拉高/撑宽的问题。
> 5. **Word (`.docx`) OOXML 行高规则与页面属性高保真还原 (`docxEngine.ts`, `docxPaginationEngine.ts`, `DocxViewer.tsx`)**：
>    - 新增 `extractDocxFormattingProfile` 与 `applyDocxFormattingAndPageFidelity`，按 ECMA-376 标准解析 `word/styles.xml`（`docDefaults`、`basedOn` 继承链）与 `word/document.xml`（段落 `<w:spacing>` 与全部 `<w:sectPr>`），精准修补 `docx-preview` 将省略 `w:lineRule` 错误退化为固定 `pt` 值及 `atLeast` 错算为 `calc(100% + Xpt)` 的缺陷，完整支持 `auto` / `atLeast` / `exact`、`beforeLines` / `afterLines` 与 `<w:docGrid w:linePitch>` 中文行网格；
>    - 完整还原并跨分页/溢出续页/打印管道透传 `<w:pgSz>`（横纵版与多种标准纸型）、`<w:pgMar>`（页边距与 `gutter` 装订线）、`<w:cols>`（多栏布局及分隔线）、`<w:vAlign>` 垂直对齐与 `<w:pgBorders>` 页面边框，并在元数据抽屉展示「OOXML 页面与排版属性」；
>    - 同步完善 `tests/harness/dom-env.mjs`（修复 `happy-dom` XML `Attr.localName` 前缀偏差并暴露 `Node`/`NodeFilter`）及 `tests/harness/discovery.mjs`（规范 DOCX/PPTX 组件交互测试为 ESM 原生执行）。

---

## [1.4.50] - 2026-11-16

> [!TIP] v1.4.50 核心升级亮点
> **Word (`.docx`) 原生一页一页物理纸张渲染、单页逐页翻阅模式与页面导航面板全面落地**：
> 1. **默认启用原生物理分页 (`paged`) 并新增单页逐页翻阅 (`single`) 模式 (`DocxViewer.tsx`)**：
>    - 将 `DocxViewer` 默认视图由连续网页流 (`fluid`) 升级为 **原生 A4 物理分页模式 (`paged`)**，打开任意 Word 文档即默认呈现一页一页独立悬浮的实体纸张（含页眉页脚、阴影边框与页码角标）；
>    - 新增 **「单页 (`single`)」** 逐页翻阅视图模式（支持 `分页` / `单页` / `流式` 三态无感切换），在单页模式下同一时刻仅聚焦渲染当前活动页，并配备底部悬浮翻页胶囊（`上一页 · X / N · 下一页`）及 `PageUp` / `PageDown` / `←` / `→` 快捷键翻页；
>    - 重置 `docx-preview` 默认注入的外层 `.docx-rendered-wrapper-wrapper` 灰色背景与内边距，使每张 `.docx-paged-sheet` 独立悬浮于工作台画布。
> 2. **物理纸张单位 (`pt` / `mm` / `cm` / `in`) 精确换算与多页切分增强 (`docxPaginationEngine.ts`)**：
>    - 新增 `parseCssLengthToPx` 单位换算器，彻底修复 `docx-preview` 输出的 `595.3pt × 841.9pt` 被 `parseFloat` 误当作 `px` 导致页面宽度缩水 25% 的缺陷，精准还原 `794px × 1123px` (96 DPI A4) 物理规格；
>    - 修复当 `docProps/app.xml` 陈旧记录 `<Pages>1</Pages>` (`expectedPageCount === 1`) 时压制超长章节自然多页切分的缺陷，并支持多 `<article>` 章节合并收集、无布局树高度估算回退以及显式 DOM 分页符切分。
> 3. **左侧导航窗口新增「页面 (Pages)」一页一页卡片视图 (`DocxTocSidebar.tsx`)**：
>    - 新增 `extractDocxPageSummaries` 提取每页页码、首标题与正文摘要，在左侧导航栏提供 **「大纲 / 页面」** 双标签切换，支持点击任意 A4 页面卡片一页一页直达目标页。

> [!NOTE] 历史版本归档提示
> 为保障发布日志可读性与轻量化浏览体验，`CHANGELOG.md` 规范默认滚动保留最近 **10 次**版本变更记录。`v1.4.49` 及更早的历史版本发布说明已完整归档至 Git 提交历史与 [GitHub Releases](https://github.com/fsyyzz/OmniView/releases)。
