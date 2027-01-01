# OmniViewer Markdown 高级富表格与数据可视化规范

> **测试目标**：验证 Markdown 表格的沉浸式交互能力，包括**吸顶表头**、**智能多态排序**（数值/日期/自然序）、**全文检索过滤**、**十字交叉行列高亮**、**状态徽章与公式内嵌**，以及针对数值型表格的一键 **原生微图表可视化 (Table to Chart)** 与 **CSV/Markdown 多态导出**。

---

## 一、微服务架构性能压测与资源开销基准表

下表包含服务的压测指标。表格支持点击表头在升序、降序与默认状态间无缝切换，点击顶部工具栏 **图表视图 (Chart)** 可直接切换为柱状图或折线图。

| 服务模块名称 | 部署实例数 | P95 延迟 (ms) | QPS 吞吐量 (k/s) | 内存占用 (MB) | 健康状态 | 交付阶段 | 核心指标公式 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| API Gateway | 8 | 12.4 | 145.8 | 380 | [SUCCESS] | [x] 已上线 | $O(\log N)$ 路由树查找 |
| Document Parser | 12 | 48.6 | 62.4 | 1420 | [SUCCESS] | [x] 已上线 | $T = \alpha \cdot S + \beta$ |
| Diagram Engine | 6 | 128.5 | 18.2 | 890 | [DONE] | [x] 已上线 | $\sigma \le 15\text{ms}$ |
| Search & Index | 4 | 35.2 | 84.5 | 1100 | [RUNNING] | [x] 已上线 | $\text{BM25} + \text{Cosine}$ |
| PlantUML Bridge | 3 | 240.0 | 8.6 | 650 | [WARN] | [ ] 灰度验证 | 远程沙箱流式中继 |
| PDF Renderer | 5 | 185.2 | 12.0 | 980 | [PENDING] | [ ] 性能调优 | Canvas 内存复用 |
| Cache Coordinator | 6 | 4.8 | 210.5 | 240 | [SUCCESS] | [x] 已上线 | $R_{hit} \ge 98.5\%$ |
| Auth & Token | 4 | 9.2 | 165.0 | 310 | [DONE] | [x] 已上线 | Ed25519 签名验签 |

---

## 二、OmniViewer 格式驱动支持矩阵

| 驱动分类 | 格式拓展名 | 渲染引擎架构 | 首屏渲染耗时 | 交互功能特性 | 稳定性评级 |
| :--- | :--- | :--- | :---: | :--- | :---: |
| **Markdown** | .md, .markdown | Marked AST + DOMPurify | 18ms | 代码着色、表格分析、思维导图跳转 | [PASS] |
| **Mermaid** | ```mermaid | Mermaid.js v13 矢量管线 | 65ms | 缩放平移、全屏放大、源码双向编辑 | [PASS] |
| **PlantUML** | .puml, .plantuml | PlantUML Server SVG 编译 | 180ms | 架构时序图、组件图、本地服务直连 | [PASS] |
| **SVG 矢量图** | .svg | Native Chromium Vector | 8ms | 标尺网格、DOM 检查器、无损缩放 | [PASS] |
| **数据网格** | .csv, .tsv | Virtual Grid Engine | 25ms | 百万级行虚拟滚动、全局模糊查找 | [PASS] |
| **思维导图** | .markmap, .mm | @markmap/parse + @markmap/view 1.x | 35ms | 节点展开收起、大纲编辑、SVG 导出 | [PASS] |

---

## 三、操作说明与快捷操作

1. **全文检索**：点击表格右上角放大镜图标，即可快速在当前表格中检索任意列的关键词，匹配行数即时反馈。
2. **多态排序**：点击任意列名，系统自动识别数字（如 `12.4`、`1420`）、单位（如 `ms`、`MB`）或文本，进行真实数值升降序排列。
3. **图表切换**：具备数值列的表格将在工具栏自动点亮 **图表视图** 按钮，点击即可查看 SVG 响应式柱状图与折线图。
4. **多格式导出**：点击 **MD** 复制 Markdown 源码，点击 **CSV** 复制或一键下载 CSV 文件。
5. **全屏沉浸视口**：点击全屏图标可在独立弹层中超宽幅滚动查看大型表格。
