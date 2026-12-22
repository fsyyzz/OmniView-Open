import { solidifySvgElement } from '../../../shared/lib/svgSolidifier';
import { convertSvgToDataUrl } from '../../../shared/lib/copyImageHelper';
import { convertCodeBlocksToWordTables } from './wordCodeTableHelper';

/**
 * OmniView 高保真文档导出引擎 (PDF 打印排版 / 原生 Word / 单文件便携 HTML)
 * 支持智能防跨页截断、SVG 矢量转嵌入高清位图、Office MSO 样式映射
 */

/**
 * 将 DOM 中的单个 SVG 元素通过 SvgSolidifier 样式固化与 Canvas 转换为高质量 PNG Base64 字符串
 * 针对 Microsoft Word 深度优化：
 * - 自动将 <foreignObject> 转为原生 <text>，防止 Word/Canvas 丢失文字
 * - 强制填充纯白背景 (#ffffff)，防止在 Word 中出现黑底
 * - 优先从真实 DOM 宿主读取 getBoundingClientRect 精确计算渲染尺寸
 */
export async function convertSvgElementToPngBase64(
  svgEl: SVGElement,
  scale = 2,
  liveSvgEl?: SVGElement | null
): Promise<string> {
  if (!svgEl || typeof window === 'undefined') return '';

  try {
    const targetSvg = (svgEl.cloneNode ? svgEl.cloneNode(true) : svgEl) as SVGElement;

    // 针对 Markmap 动态 SVG：若缺少 viewBox，则从 live DOM 的 g.getBBox() 与节点坐标计算紧凑居中边界，消除 d3-zoom 缩放位移并固化亮色变量
    const isMarkmap = Boolean(targetSvg.classList?.contains('markmap'));
    if (isMarkmap) {
      const liveG = (liveSvgEl || svgEl).querySelector?.('g') as SVGGElement | null;
      const cloneG = targetSvg.querySelector?.('g') as SVGGElement | null;
      if (!targetSvg.getAttribute('viewBox')) {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        if (liveG && typeof liveG.getBBox === 'function') {
          try {
            const bbox = liveG.getBBox();
            if (bbox && bbox.width > 0 && bbox.height > 0) {
              minX = Math.min(minX, bbox.x);
              minY = Math.min(minY, bbox.y);
              maxX = Math.max(maxX, bbox.x + bbox.width);
              maxY = Math.max(maxY, bbox.y + bbox.height);
            }
          } catch {
            // ignore
          }
        }
        const nodeEls = (liveSvgEl || svgEl).querySelectorAll?.('g.markmap-node') || [];
        nodeEls.forEach((node) => {
          const transformAttr = node.getAttribute('transform') || '';
          const m = transformAttr.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/i);
          const nx = m ? parseFloat(m[1]) : 0;
          const ny = m ? parseFloat(m[2]) : 0;
          if (Number.isNaN(nx) || Number.isNaN(ny)) return;
          const fo = node.querySelector('foreignObject');
          const fw = fo ? parseFloat(fo.getAttribute('width') || '160') || 160 : 160;
          const fh = fo ? parseFloat(fo.getAttribute('height') || '24') || 24 : 24;
          const fx = fo ? parseFloat(fo.getAttribute('x') || '0') || 0 : 0;
          const fy = fo ? parseFloat(fo.getAttribute('y') || '0') || 0 : -12;
          minX = Math.min(minX, nx + fx);
          minY = Math.min(minY, ny + fy - 4);
          maxX = Math.max(maxX, nx + fx + fw + 16);
          maxY = Math.max(maxY, ny + fy + fh + 4);
        });
        if (Number.isFinite(minX) && Number.isFinite(maxX) && maxX > minX && maxY > minY) {
          const pad = 28;
          const vx = Math.floor(minX - pad);
          const vy = Math.floor(minY - pad);
          const vw = Math.max(320, Math.ceil(maxX - minX + pad * 2));
          const vh = Math.max(180, Math.ceil(maxY - minY + pad * 2));
          targetSvg.setAttribute('viewBox', `${vx} ${vy} ${vw} ${vh}`);
          if (cloneG) cloneG.removeAttribute('transform');
        }
      }
      targetSvg.setAttribute('class', 'markmap markmap-light');
      if (targetSvg instanceof SVGElement) {
        targetSvg.style.setProperty('--markmap-text-color', '#0f172a');
        targetSvg.style.setProperty('--markmap-circle-open-bg', '#ffffff');
        targetSvg.style.setProperty('--markmap-code-bg', '#f1f5f9');
        targetSvg.style.setProperty('--markmap-code-color', '#0369a1');
        targetSvg.style.setProperty('--markmap-a-color', '#0284c7');
      }
    }

    const solidified = solidifySvgElement(targetSvg, { isDarkTheme: false, targetBgColor: '#ffffff' });

    // 优先使用 SVG 自身 viewBox 或显式像素宽高属性，避免屏幕预览区约束（如 h-[280px]/max-h-[550px]/zoom）导致导出畸变或模糊缩小
    let baseWidth = 0;
    let baseHeight = 0;
    const vb = solidified.getAttribute('viewBox') || targetSvg.getAttribute('viewBox');
    if (vb) {
      const parts = vb.trim().split(/[\s,]+/).map(Number);
      if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
        baseWidth = parts[2];
        baseHeight = parts[3];
      }
    }

    if (!baseWidth || !baseHeight) {
      const wAttr = parseCssLengthToPx(solidified.getAttribute('width'));
      const hAttr = parseCssLengthToPx(solidified.getAttribute('height'));
      if (wAttr && hAttr) {
        baseWidth = wAttr;
        baseHeight = hAttr;
      }
    }

    if ((!baseWidth || !baseHeight) && liveSvgEl && typeof liveSvgEl.getBoundingClientRect === 'function') {
      try {
        const rect = liveSvgEl.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          baseWidth = rect.width;
          baseHeight = rect.height;
        }
      } catch {
        // ignore
      }
    }

    if (!baseWidth || !baseHeight) {
      baseWidth = 600;
      baseHeight = 400;
    } else if (baseWidth < 200 && baseHeight < 100) {
      // 仅对极小图标按等比放大基线，杜绝单独抬高某一维度破坏纵横比
      const upscale = Math.max(200 / baseWidth, 100 / baseHeight);
      baseWidth *= upscale;
      baseHeight *= upscale;
    }

    if (!solidified.getAttribute('xmlns')) {
      solidified.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    }
    solidified.setAttribute('width', String(Math.round(baseWidth)));
    solidified.setAttribute('height', String(Math.round(baseHeight)));
    if (solidified.style) {
      solidified.style.removeProperty('width');
      solidified.style.removeProperty('height');
      solidified.style.removeProperty('max-width');
      solidified.style.removeProperty('max-height');
    }

    const serializer = new XMLSerializer();
    const svgXml = serializer.serializeToString(solidified);

    // 优先调用 copyImageHelper 中的高清光栅化引擎
    const png = await convertSvgToDataUrl(svgXml, {
      scale,
      backgroundColor: '#ffffff',
    });

    if (png && png.startsWith('data:image/png')) {
      return png;
    }

    // 降级 Canvas 手动绘制
    return new Promise((resolve) => {
      try {
        const width = Math.round(baseWidth * scale);
        const height = Math.round(baseHeight * scale);
        const blob = new Blob([svgXml], { type: 'image/svg+xml;charset=utf-8' });
        const blobUrl = URL.createObjectURL(blob);
        const img = new Image();
        img.crossOrigin = 'anonymous';

        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, width, height);
              ctx.drawImage(img, 0, 0, width, height);
              const pngData = canvas.toDataURL('image/png', 0.95);
              URL.revokeObjectURL(blobUrl);
              resolve(pngData);
              return;
            }
          } catch (e) {
            console.warn('Canvas export fallback failed', e);
          }
          URL.revokeObjectURL(blobUrl);
          resolve('');
        };

        img.onerror = () => {
          URL.revokeObjectURL(blobUrl);
          resolve('');
        };

        img.src = blobUrl;
      } catch {
        resolve('');
      }
    });
  } catch (err) {
    console.warn('Failed in convertSvgElementToPngBase64', err);
    return '';
  }
}

/**
 * 将任意光栅图 DataURL (如 WebP, AVIF) 转为 Word 100% 兼容的 PNG DataURL
 */
async function convertRasterDataUrlToPng(dataUrl: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0);
          resolve(canvas.toDataURL('image/png', 0.95));
          return;
        }
      } catch {
        // ignore
      }
      resolve(null);
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

/**
 * 将任意图片源 (外部 HTTP/HTTPS 外链、PlantUML 远程图表、Blob URL、本地/相对路径、SVG DataURI、WebP)
 * 转换为 Microsoft Word / WPS 深度兼容的原生 Base64 PNG/JPEG DataURI
 */
export async function convertImageSourceToBase64(
  src: string,
  liveImg?: HTMLImageElement | null
): Promise<string | null> {
  if (!src || typeof window === 'undefined') return null;

  const trimmed = src.trim();

  // 1. 如果已经是 Word 原生支持的光栅图 Base64 (PNG, JPEG, GIF, BMP)，直接复用
  if (/^data:image\/(png|jpeg|jpg|gif|bmp);base64,/i.test(trimmed)) {
    return trimmed;
  }

  // 2. 如果是 SVG DataURI (例如 PlantUML 离线缓存、Markmap、内联 SVG 图标)
  // Word 不支持在 HTML .doc 中渲染 SVG DataURI，必须栅格化为高清 PNG
  if (trimmed.startsWith('data:image/svg+xml')) {
    try {
      let svgText = '';
      if (trimmed.includes(';base64,')) {
        const base64Part = trimmed.split(';base64,')[1];
        if (typeof atob === 'function') {
          const bin = atob(base64Part);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) {
            bytes[i] = bin.charCodeAt(i);
          }
          svgText = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8').decode(bytes) : bin;
        }
      } else {
        const commaIdx = trimmed.indexOf(',');
        if (commaIdx !== -1) {
          const rawPart = trimmed.substring(commaIdx + 1);
          try {
            svgText = decodeURIComponent(rawPart);
          } catch {
            svgText = rawPart;
          }
        }
      }
      if (svgText) {
        const png = await convertSvgToDataUrl(svgText, { backgroundColor: '#ffffff', scale: 2 });
        if (png && png.startsWith('data:image/png')) {
          return png;
        }
      }
    } catch (e) {
      console.warn('[Word Export] Failed to convert SVG DataURI to PNG', e);
    }
  }

  // 3. 优先尝试从宿主 DOM 中已渲染完成的 liveImg 获取位图像素 (最快、最保真)
  if (liveImg && liveImg.complete && liveImg.naturalWidth > 0) {
    try {
      const maxDim = 1800;
      let w = liveImg.naturalWidth;
      let h = liveImg.naturalHeight;
      if (w > maxDim || h > maxDim) {
        const ratio = Math.min(maxDim / w, maxDim / h);
        w = Math.round(w * ratio);
        h = Math.round(h * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // 纯白背景防止透明通道在 Word 中黑底
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(liveImg, 0, 0, w, h);
        const isJpeg = /\.(jpe?g)(\?|$)/i.test(trimmed);
        const mime = isJpeg ? 'image/jpeg' : 'image/png';
        const dataUrl = canvas.toDataURL(mime, 0.95);
        if (dataUrl && dataUrl.startsWith('data:image/')) {
          return dataUrl;
        }
      }
    } catch {
      // 若因跨域导致 canvas 受到污染 (SecurityError)，平滑继续后续网络拉取与重构流程
    }
  }

  // 4. 网络异步拉取 (支持远程 HTTP/HTTPS 外链、PlantUML 外链、Blob URL、相对路径)
  try {
    let fetchUrl = trimmed;
    if (trimmed.startsWith('//')) {
      fetchUrl = window.location.protocol + trimmed;
    } else if (trimmed.startsWith('/') && !trimmed.startsWith('data:')) {
      fetchUrl = window.location.origin + trimmed;
    }

    const res = await fetch(fetchUrl, { mode: 'cors' });
    if (res.ok) {
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      const isSvg =
        contentType.includes('image/svg') ||
        fetchUrl.toLowerCase().includes('.svg') ||
        fetchUrl.includes('/plantuml/svg/');

      if (isSvg) {
        const svgText = await res.text();
        if (svgText) {
          const png = await convertSvgToDataUrl(svgText, { backgroundColor: '#ffffff', scale: 2 });
          if (png && png.startsWith('data:image/png')) {
            return png;
          }
        }
      } else {
        const blob = await res.blob();
        if (blob) {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve((reader.result as string) || '');
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });

          // 如果是 WebP / AVIF 等 Word 不兼容的格式，转为 PNG
          if (
            contentType.includes('webp') ||
            contentType.includes('avif') ||
            fetchUrl.toLowerCase().endsWith('.webp')
          ) {
            const png = await convertRasterDataUrlToPng(dataUrl);
            if (png) return png;
          }

          if (dataUrl && dataUrl.startsWith('data:image/')) {
            return dataUrl;
          }
        }
      }
    }
  } catch (err) {
    // 若 fetch 失败 (例如 PlantUML 远程图表请求受限)，尝试请求其官方或自建服务 PNG 端点
    if (trimmed.includes('plantuml.com') || trimmed.includes('/svg/')) {
      try {
        const pngUrl = trimmed.replace('/svg/', '/png/');
        const resPng = await fetch(pngUrl, { mode: 'cors' });
        if (resPng.ok) {
          const blob = await resPng.blob();
          const dataUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve((reader.result as string) || '');
            reader.onerror = () => resolve('');
            reader.readAsDataURL(blob);
          });
          if (dataUrl && dataUrl.startsWith('data:image/')) {
            return dataUrl;
          }
        }
      } catch {
        // ignore
      }
    }
  }

  // 5. 跨域匿名 Image 载入重试 (针对支持 CORS 的第三方 CDN)
  try {
    const dataUrl = await new Promise<string>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const maxDim = 1800;
          let w = img.naturalWidth || 600;
          let h = img.naturalHeight || 400;
          if (w > maxDim || h > maxDim) {
            const ratio = Math.min(maxDim / w, maxDim / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL('image/png', 0.95));
            return;
          }
        } catch {
          // ignore
        }
        resolve('');
      };
      img.onerror = () => resolve('');
      img.src = trimmed;
    });

    if (dataUrl && dataUrl.startsWith('data:image/')) {
      return dataUrl;
    }
  } catch {
    // ignore
  }

  return null;
}

/**
 * 清理 DOM 节点中的交互控件（工具栏、复制按钮、缩放控制器等）
 */
export function cleanInteractiveElements(root: HTMLElement): void {
  // 1. 展开所有被折叠的 details（Callout、卡片组、FAQ 等），确保打印和导出时不丢失折叠内容
  root.querySelectorAll('details').forEach((el) => {
    el.setAttribute('open', '');
  });

  // 2. 处理多标签组 (Tabs)：在移除交互按钮前提取各 Tab 标题并转化为打印友好的徽标，同时展开全部 Tab 面板
  root.querySelectorAll('.ov-tab-group').forEach((group) => {
    const navButtons = Array.from(group.querySelectorAll('.ov-tab-btn')) as HTMLElement[];
    const panels = Array.from(group.querySelectorAll('.ov-tab-panel')) as HTMLElement[];

    panels.forEach((panel, idx) => {
      panel.style.display = 'block';
      const labelText =
        navButtons[idx]?.textContent?.trim() ||
        panel.getAttribute('data-tab-label') ||
        `Tab ${idx + 1}`;
      if (!panel.querySelector('.ov-tab-print-badge')) {
        const badge = document.createElement('div');
        badge.className = 'ov-tab-print-badge';
        badge.innerHTML = `<span class="ov-tab-print-tag">标签页: ${labelText}</span>`;
        panel.insertBefore(badge, panel.firstChild);
      }
    });
  });

  const selectorsToRemove = [
    '.diagram-header',
    '.diagram-compact-trigger',
    '.diagram-node-link-badge',
    '.ov-external-badge-wrapper',
    '.ov-external-diagram-badge-pill',
    '.ov-clipboard-ignore',
    '[data-clipboard-ignore]',
    '.markdown-lazy-placeholder',
    '.code-block-header',
    '.diagram-tools',
    '.markdown-toolbar',
    '.markdown-outline',
    '.markdown-outline-sidebar',
    '.doc-status-bar',
    '#doc-status-bar',
    '#workbench-header',
    '#workbench-sidebar',
    '#workbench-statusbar',
    '.table-block-toolbar',
    '.ov-table-block-toolbar',
    '.table-block-footer',
    '.ov-table-block-footer',
    '.ov-table-sort-icon',
    '.ov-col-resizer',
    '.ov-callout-fold-icon',
    '.ov-faq-chevron',
    '.ov-block-action-bar',
    '.ov-bubble-toolbar',
    '.lightbox-modal',
    '.code-lightbox-modal',
    '.ov-table-lightbox-modal',
    '.no-print',
    'button',
    '.ov-image-fallback',
  ];

  selectorsToRemove.forEach((sel) => {
    root.querySelectorAll(sel).forEach((el) => el.remove());
  });

  // 表头排序仅用于交互态；导出/打印去掉点击暗示
  root.querySelectorAll('th').forEach((th) => {
    const el = th as HTMLElement;
    el.style.cursor = 'default';
    if (el.title && /sort|排序/i.test(el.title)) {
      el.removeAttribute('title');
    }
  });

  // 展开所有被折叠的代码块
  root.querySelectorAll('.code-block-content').forEach((el) => {
    (el as HTMLElement).style.display = 'block';
  });

  // 重置所有缩放变换与屏幕端固定高度/滚动裁切限制，确保导出的图表按原始比例完整舒展
  root.querySelectorAll('.diagram-canvas, .diagram-canvas-inner, .markdown-diagram-svg-canvas, .markdown-diagram > div, .markdown-diagram > div > div[style*="transform"]').forEach((el) => {
    const htmlEl = el as HTMLElement;
    if (htmlEl.style) {
      htmlEl.style.transform = 'none';
      htmlEl.style.maxHeight = 'none';
      htmlEl.style.height = 'auto';
      htmlEl.style.overflow = 'visible';
      if (htmlEl.classList.contains('diagram-canvas') || htmlEl.classList.contains('markdown-diagram-svg-canvas')) {
        htmlEl.style.width = '100%';
        htmlEl.style.maxWidth = '100%';
      }
    }
  });
  root.querySelectorAll('.markdown-diagram img, .diagram-canvas img').forEach((imgEl) => {
    const htmlImg = imgEl as HTMLImageElement;
    if (htmlImg.style) {
      htmlImg.style.maxHeight = '';
      htmlImg.style.height = 'auto';
      htmlImg.style.maxWidth = '100%';
      htmlImg.style.width = 'auto';
    }
  });
}

/** Word A4 纸张与排版区几何常量 (与 @page Section1 严格对齐: 595.3pt × 841.9pt, margin 72pt) */
export const WORD_PAGE_WIDTH_PT = 595.3;
export const WORD_PAGE_HEIGHT_PT = 841.9;
export const WORD_PAGE_MARGIN_PT = 72.0;
/** A4 可用正文区宽度 (595.3 - 72 * 2 = 451.3pt ≈ 601.7px @ 96 DPI) */
export const WORD_CONTENT_WIDTH_PT = WORD_PAGE_WIDTH_PT - WORD_PAGE_MARGIN_PT * 2;
/** A4 可用正文区高度 (841.9 - 72 * 2 = 697.9pt ≈ 930.5px @ 96 DPI) */
export const WORD_CONTENT_HEIGHT_PT = WORD_PAGE_HEIGHT_PT - WORD_PAGE_MARGIN_PT * 2;
/** 预留安全边距避免 Word / WPS / LibreOffice 舍入溢出 (435pt = 580px @ 96 DPI) */
export const WORD_MAX_IMAGE_WIDTH_PT = 435;
export const WORD_MAX_IMAGE_WIDTH_PX = 580;
/** 单张图片最大高度上限，避免超高竖图被 Word 单页底部截断 (645pt = 860px @ 96 DPI) */
export const WORD_MAX_IMAGE_HEIGHT_PT = 645;
export const WORD_MAX_IMAGE_HEIGHT_PX = 860;

export interface WordImageFitResult {
  widthPx: number;
  heightPx: number;
  widthPt: number;
  heightPt: number;
  scaled: boolean;
}

export interface WordImageFitOptions {
  maxWidthPx?: number;
  maxHeightPx?: number;
  preferredWidthPx?: number | null;
  preferredHeightPx?: number | null;
}

/**
 * 将 Base64 字符串解码为字节数组 (兼容浏览器 atob 与 Node Buffer)
 */
function decodeBase64Bytes(base64: string, maxChars?: number): Uint8Array | null {
  try {
    const clean = base64.replace(/\s+/g, '');
    const sliceLen = maxChars ? Math.min(clean.length, Math.ceil(maxChars / 4) * 4) : clean.length;
    const chunk = clean.slice(0, sliceLen);
    if (!chunk) return null;

    if (typeof atob === 'function') {
      const bin = atob(chunk);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return bytes;
    }

    if (typeof Buffer !== 'undefined') {
      return new Uint8Array(Buffer.from(chunk, 'base64'));
    }
  } catch {
    // ignore malformed base64
  }
  return null;
}

/**
 * 同步从常见光栅图 Base64 DataURL 的二进制文件头解析原始像素宽高 (PNG / JPEG / GIF / BMP / WebP)
 * 避免 Word 导出时因图片尚未完成异步解码而丢失尺寸，并保证高 DPI 导出下精确等比缩放
 */
export function readDataUrlImageDimensions(dataUrl: string): { width: number; height: number } | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:image\/([a-z0-9.+-]+);base64,(.+)$/i);
  if (!match) return null;

  const subtype = match[1].toLowerCase();
  const payload = match[2];

  const isValidDims = (w: number, h: number) =>
    Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 && w <= 65536 && h <= 65536;

  // PNG: 8 字节签名 + IHDR (宽 @16..19, 高 @20..23, Big-Endian)
  if (subtype === 'png') {
    const bytes = decodeBase64Bytes(payload, 64);
    if (
      bytes &&
      bytes.length >= 24 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    ) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const width = view.getUint32(16, false);
      const height = view.getUint32(20, false);
      return isValidDims(width, height) ? { width, height } : null;
    }
    return null;
  }

  // GIF: GIF87a / GIF89a (宽 @6..7, 高 @8..9, Little-Endian)
  if (subtype === 'gif') {
    const bytes = decodeBase64Bytes(payload, 32);
    if (bytes && bytes.length >= 10 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const width = view.getUint16(6, true);
      const height = view.getUint16(8, true);
      return isValidDims(width, height) ? { width, height } : null;
    }
    return null;
  }

  // BMP: 'BM' (宽 @18..21, 高 @22..25, Little-Endian signed int32)
  if (subtype === 'bmp' || subtype === 'x-ms-bmp') {
    const bytes = decodeBase64Bytes(payload, 64);
    if (bytes && bytes.length >= 26 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const width = view.getInt32(18, true);
      const height = Math.abs(view.getInt32(22, true));
      return isValidDims(width, height) ? { width, height } : null;
    }
    return null;
  }

  // WebP: RIFF....WEBP (VP8 / VP8L / VP8X)
  if (subtype === 'webp') {
    const bytes = decodeBase64Bytes(payload, 64);
    if (
      bytes &&
      bytes.length >= 30 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
      if (chunk === 'VP8X') {
        const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
        const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
        return isValidDims(width, height) ? { width, height } : null;
      }
      if (chunk === 'VP8 ' && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
        const width = view.getUint16(26, true) & 0x3fff;
        const height = view.getUint16(28, true) & 0x3fff;
        return isValidDims(width, height) ? { width, height } : null;
      }
      if (chunk === 'VP8L' && bytes[20] === 0x2f) {
        const bits = view.getUint32(21, true);
        const width = (bits & 0x3fff) + 1;
        const height = ((bits >> 14) & 0x3fff) + 1;
        return isValidDims(width, height) ? { width, height } : null;
      }
    }
    return null;
  }

  // JPEG: 扫描段标记定位 SOF0..SOF15 (排除 DHT/DAC/JPG 扩展段)
  if (subtype === 'jpeg' || subtype === 'jpg') {
    const parseJpegBytes = (bytes: Uint8Array | null): { width: number; height: number } | null => {
      if (!bytes || bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      let offset = 2;
      while (offset + 4 < bytes.length) {
        if (bytes[offset] !== 0xff) {
          offset++;
          continue;
        }
        while (offset < bytes.length && bytes[offset] === 0xff) {
          offset++;
        }
        if (offset >= bytes.length) break;
        const marker = bytes[offset++];
        // 独立无负载标记 (RST0..RST7, SOI, EOI, TEM)
        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
          continue;
        }
        if (offset + 2 > bytes.length) break;
        const segLen = view.getUint16(offset, false);
        if (segLen < 2) break;
        const isSof =
          marker >= 0xc0 &&
          marker <= 0xcf &&
          marker !== 0xc4 &&
          marker !== 0xc8 &&
          marker !== 0xcc;
        if (isSof && offset + 7 <= bytes.length) {
          const height = view.getUint16(offset + 3, false);
          const width = view.getUint16(offset + 5, false);
          return isValidDims(width, height) ? { width, height } : null;
        }
        offset += segLen;
      }
      return null;
    };

    // 先仅解码前 96KB (覆盖绝大多数带 EXIF 的 JPEG)，未命中再全量解码
    const fast = parseJpegBytes(decodeBase64Bytes(payload, 131072));
    if (fast) return fast;
    if (payload.length > 131072) {
      return parseJpegBytes(decodeBase64Bytes(payload));
    }
  }

  return null;
}

/**
 * 解析 CSS / HTML 长度值为标准 CSS 像素 (96 DPI)
 */
function parseCssLengthToPx(raw: string | null | undefined, referencePx?: number): number | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === 'auto' || trimmed === 'none' || trimmed === 'initial' || trimmed === 'inherit') {
    return null;
  }
  const match = trimmed.match(/^([0-9]+(?:\.[0-9]+)?)(px|pt|in|cm|mm|%)?$/);
  if (!match) return null;
  const val = parseFloat(match[1]);
  if (!Number.isFinite(val) || val <= 0) return null;
  const unit = match[2] || 'px';
  switch (unit) {
    case 'px':
      return val;
    case 'pt':
      return (val * 96) / 72;
    case 'in':
      return val * 96;
    case 'cm':
      return (val * 96) / 2.54;
    case 'mm':
      return (val * 96) / 25.4;
    case '%':
      return referencePx && referencePx > 0 ? (val / 100) * referencePx : null;
    default:
      return null;
  }
}

/**
 * 根据图片所处的 Word 文档容器上下文 (正文、引用/Callout、列表、表格单元格) 计算可用最大像素边界
 */
function getWordImageContainerBounds(el: Element): { maxWidthPx: number; maxHeightPx: number } {
  let maxWidthPx = WORD_MAX_IMAGE_WIDTH_PX;
  const maxHeightPx = WORD_MAX_IMAGE_HEIGHT_PX;

  const cell = el.closest?.('td, th') as HTMLElement | null;
  if (cell) {
    const table = cell.closest?.('table');
    const firstRow = table?.querySelector?.('tr');
    if (firstRow) {
      const cells = Array.from(firstRow.children).filter(
        (child) => child.tagName === 'TD' || child.tagName === 'TH'
      );
      const totalCols = cells.reduce((sum, c) => {
        const span = parseInt(c.getAttribute('colspan') || '1', 10);
        return sum + (Number.isFinite(span) && span > 0 ? span : 1);
      }, 0);
      if (totalCols > 1) {
        const cellSpan = parseInt(cell.getAttribute('colspan') || '1', 10);
        const effectiveSpan = Number.isFinite(cellSpan) && cellSpan > 0 ? Math.min(cellSpan, totalCols) : 1;
        const perCol = Math.floor((WORD_MAX_IMAGE_WIDTH_PX - totalCols * 20) / totalCols);
        maxWidthPx = Math.max(120, Math.min(WORD_MAX_IMAGE_WIDTH_PX, perCol * effectiveSpan));
      }
    }
    return { maxWidthPx, maxHeightPx };
  }

  if (el.closest?.('blockquote, .ov-callout')) {
    maxWidthPx -= 36;
  }
  if (el.closest?.('li')) {
    maxWidthPx -= 28;
  }

  return {
    maxWidthPx: Math.max(120, maxWidthPx),
    maxHeightPx,
  };
}

/**
 * 在样式重置前提取作者在 Markdown / HTML 中声明的尺寸意图 (例如 ![alt|400](url), ![alt|60%](url), <img width="300">)
 */
function parseAuthorImageSizeHints(
  img: HTMLImageElement,
  containerMaxWidthPx: number,
  containerMaxHeightPx: number
): WordImageFitOptions {
  const styleMaxW = parseCssLengthToPx(img.style?.maxWidth, containerMaxWidthPx);
  const styleMaxH = parseCssLengthToPx(img.style?.maxHeight, containerMaxHeightPx);

  const effectiveMaxWidthPx = styleMaxW
    ? Math.min(containerMaxWidthPx, styleMaxW)
    : containerMaxWidthPx;
  const effectiveMaxHeightPx = styleMaxH
    ? Math.min(containerMaxHeightPx, styleMaxH)
    : containerMaxHeightPx;

  const rawStyleW = (img.style?.width || '').trim().toLowerCase();
  const rawStyleH = (img.style?.height || '').trim().toLowerCase();
  const rawAttrW = img.getAttribute('width');
  const rawAttrH = img.getAttribute('height');

  // OmniView Markdown 修饰符 ![alt|480](url) / ![alt|60%](url) 会输出 "max-width: X; width: 100%;"
  // 此时 width: 100% 仅作响应式容器约束，不代表将小图放大至整页宽度
  const isResponsiveFullWidth = rawStyleW === '100%';

  let preferredWidthPx: number | null = null;
  if (!isResponsiveFullWidth) {
    preferredWidthPx =
      parseCssLengthToPx(rawStyleW, containerMaxWidthPx) ??
      parseCssLengthToPx(rawAttrW, containerMaxWidthPx);
  }

  let preferredHeightPx: number | null = null;
  if (rawStyleH !== '100%') {
    preferredHeightPx =
      parseCssLengthToPx(rawStyleH, containerMaxHeightPx) ??
      parseCssLengthToPx(rawAttrH, containerMaxHeightPx);
  }

  return {
    maxWidthPx: effectiveMaxWidthPx,
    maxHeightPx: effectiveMaxHeightPx,
    preferredWidthPx,
    preferredHeightPx,
  };
}

/**
 * 计算图片在 Word A4 页面排版区内的等比适配尺寸：
 * - 宽度严格不超过文档可用宽度 (默认 580px / 435pt)，高度不超过单页安全高度 (默认 860px / 645pt)
 * - 保持原始纵横比，绝不拉伸变形
 * - 小图保持原始尺寸，绝不无故放大模糊
 */
export function calculateWordImageDimensions(
  naturalWidth: number,
  naturalHeight: number,
  options: WordImageFitOptions = {}
): WordImageFitResult | null {
  const maxW = Math.max(
    40,
    Math.min(options.maxWidthPx ?? WORD_MAX_IMAGE_WIDTH_PX, WORD_MAX_IMAGE_WIDTH_PX)
  );
  const maxH = Math.max(
    40,
    Math.min(options.maxHeightPx ?? WORD_MAX_IMAGE_HEIGHT_PX, WORD_MAX_IMAGE_HEIGHT_PX)
  );

  const hasNatural =
    Number.isFinite(naturalWidth) &&
    Number.isFinite(naturalHeight) &&
    naturalWidth > 0 &&
    naturalHeight > 0;

  const prefW =
    options.preferredWidthPx && Number.isFinite(options.preferredWidthPx) && options.preferredWidthPx > 0
      ? options.preferredWidthPx
      : null;
  const prefH =
    options.preferredHeightPx && Number.isFinite(options.preferredHeightPx) && options.preferredHeightPx > 0
      ? options.preferredHeightPx
      : null;

  let targetW = 0;
  let targetH = 0;

  if (hasNatural) {
    targetW = naturalWidth;
    targetH = naturalHeight;
    if (prefW && prefH) {
      const natRatio = naturalWidth / naturalHeight;
      const prefRatio = prefW / prefH;
      // 若作者声明的 width/height 纵横比与真实图片偏差超过 10%，按宽度等比还原以防挤压变形
      if (Math.abs(prefRatio - natRatio) / natRatio > 0.1) {
        targetW = prefW;
        targetH = (prefW * naturalHeight) / naturalWidth;
      } else {
        targetW = prefW;
        targetH = prefH;
      }
    } else if (prefW) {
      targetW = prefW;
      targetH = (prefW * naturalHeight) / naturalWidth;
    } else if (prefH) {
      targetH = prefH;
      targetW = (prefH * naturalWidth) / naturalHeight;
    }
  } else if (prefW && prefH) {
    targetW = prefW;
    targetH = prefH;
  } else {
    return null;
  }

  const scale = Math.min(1, maxW / targetW, maxH / targetH);
  const widthPx = Math.max(1, Math.round(targetW * scale));
  const heightPx = Math.max(1, Math.round(targetH * scale));
  const widthPt = Number((widthPx * 0.75).toFixed(1));
  const heightPt = Number((heightPx * 0.75).toFixed(1));

  return {
    widthPx,
    heightPx,
    widthPt,
    heightPt,
    scaled: scale < 1,
  };
}

/**
 * 浏览器环境异步探测图片自然像素尺寸兜底 (当二进制头解析与 liveImg 均未命中时调用)
 */
async function loadImageNaturalDimensions(src: string): Promise<{ width: number; height: number } | null> {
  if (!src || typeof Image === 'undefined') return null;
  return new Promise((resolve) => {
    let settled = false;
    const finish = (dims: { width: number; height: number } | null) => {
      if (settled) return;
      settled = true;
      resolve(dims);
    };
    const timer = typeof setTimeout === 'function' ? setTimeout(() => finish(null), 1500) : null;
    try {
      const probe = new Image();
      probe.onload = () => {
        if (timer) clearTimeout(timer);
        if (probe.naturalWidth > 0 && probe.naturalHeight > 0) {
          finish({ width: probe.naturalWidth, height: probe.naturalHeight });
        } else {
          finish(null);
        }
      };
      probe.onerror = () => {
        if (timer) clearTimeout(timer);
        finish(null);
      };
      probe.src = src;
    } catch {
      if (timer) clearTimeout(timer);
      finish(null);
    }
  });
}

/**
 * 读取 SVG 在导出前的逻辑显示尺寸 (避免高倍超采样光栅化后图片尺寸被放大至 1800px+)
 */
function measureSvgLogicalDimensions(
  svgEl: SVGElement,
  liveSvgEl?: SVGElement | null
): { width: number; height: number } | null {
  const vb = svgEl.getAttribute('viewBox') || liveSvgEl?.getAttribute('viewBox');
  if (vb) {
    const parts = vb.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      return { width: parts[2], height: parts[3] };
    }
  }

  const wAttr = parseCssLengthToPx(svgEl.getAttribute('width'));
  const hAttr = parseCssLengthToPx(svgEl.getAttribute('height'));
  if (wAttr && hAttr) {
    return { width: wAttr, height: hAttr };
  }

  if (liveSvgEl && typeof liveSvgEl.getBoundingClientRect === 'function') {
    try {
      const rect = liveSvgEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return { width: rect.width, height: rect.height };
      }
    } catch {
      // ignore
    }
  }

  return null;
}

/**
 * 为 Word 导出的 <img> 元素写入跨端兼容的精确缩放尺寸:
 * - 同时写入 HTML width/height 属性 (96 DPI px) 与内联 CSS width/height (pt)，
 *   确保 Microsoft Word (Windows/macOS)、WPS Office 与 LibreOffice 均按文档可用宽度等比缩放，
 *   彻底避免 Word 忽略 max-width: 100% 导致按原图尺寸撑爆页面宽度的问题。
 */
function applyWordImageSizing(
  img: HTMLImageElement,
  fit: WordImageFitResult | null,
  fallbackMaxWidthPx: number
): void {
  img.removeAttribute('onerror');
  img.removeAttribute('loading');
  img.removeAttribute('decoding');
  img.removeAttribute('srcset');
  img.removeAttribute('sizes');
  img.removeAttribute('crossorigin');
  img.classList.remove('ov-img-broken');

  img.style.display = 'block';
  img.style.margin = '12pt auto';
  img.style.border = 'none';
  img.style.borderWidth = '0';

  if (fit) {
    img.setAttribute('width', String(fit.widthPx));
    img.setAttribute('height', String(fit.heightPx));
    img.style.width = `${fit.widthPt}pt`;
    img.style.height = `${fit.heightPt}pt`;
    img.style.maxWidth = '100%';
    img.style.maxHeight = '';
  } else {
    const fallbackPt = Number(
      (Math.min(Math.max(120, fallbackMaxWidthPx), WORD_MAX_IMAGE_WIDTH_PX) * 0.75).toFixed(1)
    );
    img.removeAttribute('width');
    img.removeAttribute('height');
    img.style.width = '';
    img.style.maxWidth = `${fallbackPt}pt`;
    img.style.height = 'auto';
  }
}

/**
 * 构建原生 Microsoft Word 兼容格式 (.doc) 完整 HTML 文档内容
 * 内置 Office MSO 专有命名空间与 A4 排版样式，自动将 Canvas/SVG/外链图片转换为高清内嵌位图并按文档宽度等比缩放
 */
export async function buildWordDocumentHtml(documentTitle: string, container: HTMLElement): Promise<string> {
  const clone = container.cloneNode(true) as HTMLElement;

  // 在 cleanInteractiveElements 删除工具栏/按钮/外部挂载角标前建立 1:1 真实 DOM 节点映射，彻底杜绝索引错位
  const liveCanvasMap = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
  const liveCanvasesBeforeClean = Array.from(container.querySelectorAll('canvas'));
  Array.from(clone.querySelectorAll('canvas')).forEach((c, idx) => {
    if (liveCanvasesBeforeClean[idx]) {
      liveCanvasMap.set(c, liveCanvasesBeforeClean[idx]);
    }
  });

  const liveSvgMap = new WeakMap<SVGElement, SVGElement>();
  const liveSvgsBeforeClean = Array.from(container.querySelectorAll('svg'));
  Array.from(clone.querySelectorAll('svg')).forEach((svg, idx) => {
    if (liveSvgsBeforeClean[idx]) {
      liveSvgMap.set(svg, liveSvgsBeforeClean[idx]);
    }
  });

  const liveImgMap = new WeakMap<HTMLImageElement, HTMLImageElement>();
  const liveImgsBeforeClean = Array.from(container.querySelectorAll('img'));
  Array.from(clone.querySelectorAll('img')).forEach((img, idx) => {
    if (liveImgsBeforeClean[idx]) {
      liveImgMap.set(img, liveImgsBeforeClean[idx]);
    }
  });

  cleanInteractiveElements(clone);

  // 1. 将所有 Canvas 元素 (如 ECharts 图表、画布绘图等) 转换为高保真内嵌 Base64 PNG 图片并按文档宽度缩放
  const cloneCanvases = Array.from(clone.querySelectorAll('canvas'));
  cloneCanvases.forEach((c) => {
    try {
      const liveC = liveCanvasMap.get(c) || c;
      if (liveC && liveC.width > 0 && liveC.height > 0) {
        const dataUrl = liveC.toDataURL('image/png');
        if (dataUrl && dataUrl.startsWith('data:image/png')) {
          const bounds = getWordImageContainerBounds(c);
          let logicalW = 0;
          let logicalH = 0;
          if (typeof liveC.getBoundingClientRect === 'function') {
            try {
              const rect = liveC.getBoundingClientRect();
              if (rect.width > 0 && rect.height > 0) {
                logicalW = rect.width;
                logicalH = rect.height;
              }
            } catch {
              // ignore
            }
          }
          if (!logicalW || !logicalH) {
            const dpr = typeof window !== 'undefined' && window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
            logicalW = liveC.clientWidth || liveC.width / dpr;
            logicalH = liveC.clientHeight || liveC.height / dpr;
          }
          const fit = calculateWordImageDimensions(logicalW, logicalH, bounds);
          const img = document.createElement('img');
          img.src = dataUrl;
          img.alt = 'Rendered Canvas Diagram';
          applyWordImageSizing(img, fit, bounds.maxWidthPx);
          img.setAttribute('data-ov-word-processed', '1');
          c.parentNode?.replaceChild(img, c);
        }
      }
    } catch (err) {
      console.warn('[Word Export] Failed to convert canvas to image', err);
    }
  });

  // 2. 将所有 SVG (Mermaid, Graphviz, Svg, Markmap, DomainStory 等) 深度固化并转换为内嵌高清 PNG 图片并按文档宽度缩放
  const cloneSvgs = Array.from(clone.querySelectorAll('svg'));
  await Promise.all(
    cloneSvgs.map(async (svg) => {
      try {
        if (svg.classList?.contains('animate-spin')) {
          svg.remove();
          return;
        }
        const liveSvg = liveSvgMap.get(svg) || svg;
        const bounds = getWordImageContainerBounds(svg);
        const logicalDims = measureSvgLogicalDimensions(svg, liveSvg);
        const pngBase64 = await convertSvgElementToPngBase64(svg, 2, liveSvg);
        if (pngBase64 && pngBase64.startsWith('data:image/')) {
          const pngDims = readDataUrlImageDimensions(pngBase64);
          const sourceW = logicalDims?.width || pngDims?.width || 0;
          const sourceH = logicalDims?.height || pngDims?.height || 0;
          const fit = calculateWordImageDimensions(sourceW, sourceH, bounds);
          const img = document.createElement('img');
          img.src = pngBase64;
          img.alt = svg.getAttribute('aria-label') || 'Exported Diagram';
          applyWordImageSizing(img, fit, bounds.maxWidthPx);
          img.setAttribute('data-ov-word-processed', '1');
          svg.parentNode?.replaceChild(img, svg);
        }
      } catch (err) {
        console.warn('[Word Export] Failed to convert SVG to image for Word export', err);
      }
    })
  );

  // 3. 将所有 <img> 图片（外链网络图片、PlantUML 架构图、Blob 本地缓存、相对路径、SVG DataURI）
  // 深度光栅化并转为内嵌式 Base64 PNG/JPEG DataURI，同时按 Word 文档可用宽度等比缩放，彻底杜绝断链与宽度溢出
  const liveImgs = Array.from(container.querySelectorAll('img'));
  const cloneImgs = Array.from(clone.querySelectorAll('img')).filter(
    (img) => img.getAttribute('data-ov-word-processed') !== '1'
  );
  await Promise.all(
    cloneImgs.map(async (img) => {
      const src = img.getAttribute('src') || img.src || '';
      if (!src) return;

      const bounds = getWordImageContainerBounds(img);
      const authorHints = parseAuthorImageSizeHints(img, bounds.maxWidthPx, bounds.maxHeightPx);

      let liveImg = liveImgMap.get(img) || null;
      if (!liveImg || (liveImg.getAttribute('src') !== src && liveImg.src !== img.src)) {
        liveImg = liveImgs.find((li) => li.getAttribute('src') === src || li.src === img.src) || null;
      }

      let finalSrc = src;
      try {
        const base64DataUrl = await convertImageSourceToBase64(src, liveImg);
        if (base64DataUrl && base64DataUrl.startsWith('data:image/')) {
          img.setAttribute('src', base64DataUrl);
          img.src = base64DataUrl;
          finalSrc = base64DataUrl;
        }
      } catch (err) {
        console.warn('[Word Export] Failed to embed image to base64', src, err);
      }

      // 优先读取原图自然尺寸 (liveImg -> Base64 文件头解析 -> 异步解码 -> liveImg 布局兜底)
      let naturalW = 0;
      let naturalH = 0;
      if (liveImg && liveImg.complete && liveImg.naturalWidth > 0 && liveImg.naturalHeight > 0) {
        naturalW = liveImg.naturalWidth;
        naturalH = liveImg.naturalHeight;
      }
      if (!naturalW || !naturalH) {
        const headerDims = readDataUrlImageDimensions(finalSrc);
        if (headerDims) {
          naturalW = headerDims.width;
          naturalH = headerDims.height;
        }
      }
      if (!naturalW || !naturalH) {
        const loadedDims = await loadImageNaturalDimensions(finalSrc);
        if (loadedDims) {
          naturalW = loadedDims.width;
          naturalH = loadedDims.height;
        }
      }
      if ((!naturalW || !naturalH) && liveImg && typeof liveImg.getBoundingClientRect === 'function') {
        try {
          const rect = liveImg.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            naturalW = rect.width;
            naturalH = rect.height;
          }
        } catch {
          // ignore
        }
      }

      const fit = calculateWordImageDimensions(naturalW, naturalH, authorHints);
      applyWordImageSizing(img, fit, authorHints.maxWidthPx ?? bounds.maxWidthPx);
    })
  );

  // 清除内部处理标记，保持导出的 Word HTML 干净无冗余属性
  clone.querySelectorAll('img[data-ov-word-processed]').forEach((img) => {
    img.removeAttribute('data-ov-word-processed');
  });

  // 4. 将带行号的 Markdown 代码块 (.markdown-code-block / .code-block-body) 转换为 Word 原生 2 列逐行对齐表格
  // 彻底解决 Word / WPS 不支持 CSS flex 导致行号槽 (.code-line-gutter) 与代码正文 (<pre>) 上下分离的问题
  convertCodeBlocksToWordTables(clone);

  // 4.1 其余未包含行号槽的孤立 <pre> 代码块优化为 Word 专用底色框与等宽字体
  clone.querySelectorAll('pre').forEach((pre) => {
    if (pre.closest?.('[data-word-code-table]')) return;
    pre.style.backgroundColor = '#f8fafc';
    pre.style.border = '1pt solid #e2e8f0';
    pre.style.padding = '8pt 12pt';
    pre.style.margin = '10pt 0';
    pre.style.fontFamily = "'Consolas', 'Courier New', monospace";
    pre.style.fontSize = '9.5pt';
    pre.style.whiteSpace = 'pre-wrap';
    pre.style.wordBreak = 'break-word';
  });

  // 5. 将普通数据表格设置兼容 Word 的边框属性 (跳过 Word 专属双列代码表格，避免破坏逐行无格线排版)
  clone.querySelectorAll('table').forEach((tbl) => {
    if (tbl.hasAttribute('data-word-code-table') || tbl.closest?.('[data-word-code-table]')) {
      return;
    }
    tbl.setAttribute('border', '1');
    tbl.setAttribute('cellspacing', '0');
    tbl.setAttribute('cellpadding', '6');
    tbl.style.borderCollapse = 'collapse';
    tbl.style.width = '100%';
    tbl.style.margin = '12pt 0';
    tbl.querySelectorAll('th').forEach((th) => {
      th.style.backgroundColor = '#f1f5f9';
      th.style.border = '1pt solid #cbd5e1';
      th.style.fontWeight = 'bold';
    });
    tbl.querySelectorAll('td').forEach((td) => {
      td.style.border = '1pt solid #cbd5e1';
    });
  });

  // 6. 引用块 Callout 优化
  clone.querySelectorAll('blockquote').forEach((bq) => {
    bq.style.borderLeft = '3pt solid #3b82f6';
    bq.style.backgroundColor = '#f0f9ff';
    bq.style.padding = '6pt 12pt';
    bq.style.margin = '8pt 0';
    bq.style.color = '#1e40af';
  });

  // 7. 组合 Microsoft Word 专有 MSO HTML 模板
  const safeTitle = (documentTitle || 'OmniView Document').replace(/[<>&"]/g, '');
  return `<!DOCTYPE html>
<html xmlns:o='urn:schemas-microsoft-com:office:office'
      xmlns:w='urn:schemas-microsoft-com:office:word'
      xmlns='http://www.w3.org/TR/REC-html40'>
<head>
  <meta charset="utf-8">
  <title>${safeTitle}</title>
  <!--[if gte mso 9]>
  <xml>
    <w:WordDocument>
      <w:View>Print</w:View>
      <w:Zoom>100</w:Zoom>
      <w:DoNotOptimizeForBrowser/>
    </w:WordDocument>
  </xml>
  <![endif]-->
  <style>
    @page Section1 {
      size: ${WORD_PAGE_WIDTH_PT}pt ${WORD_PAGE_HEIGHT_PT}pt; /* A4 标准纸张尺寸 */
      margin: ${WORD_PAGE_MARGIN_PT}.0pt ${WORD_PAGE_MARGIN_PT}.0pt ${WORD_PAGE_MARGIN_PT}.0pt ${WORD_PAGE_MARGIN_PT}.0pt;
      mso-header-margin: 35.4pt;
      mso-footer-margin: 35.4pt;
      mso-paper-source: 0;
    }
    div.Section1 { page: Section1; }
    body {
      font-family: 'Calibri', 'Microsoft YaHei', -apple-system, sans-serif;
      font-size: 11pt;
      line-height: 1.65;
      color: #1e293b;
      background-color: #ffffff;
    }
    h1 {
      font-size: 18pt;
      font-weight: bold;
      color: #0f172a;
      margin-top: 18pt;
      margin-bottom: 6pt;
      page-break-after: avoid;
    }
    h2 {
      font-size: 14pt;
      font-weight: bold;
      color: #1e293b;
      margin-top: 14pt;
      margin-bottom: 5pt;
      page-break-after: avoid;
    }
    h3 {
      font-size: 12pt;
      font-weight: bold;
      color: #334155;
      margin-top: 10pt;
      margin-bottom: 4pt;
      page-break-after: avoid;
    }
    p {
      margin-top: 0;
      margin-bottom: 6pt;
    }
    ul, ol {
      margin-top: 0;
      margin-bottom: 6pt;
      padding-left: 20pt;
    }
    li {
      margin-bottom: 3pt;
    }
    img {
      max-width: ${WORD_MAX_IMAGE_WIDTH_PT}pt;
      display: block;
      margin: 12pt auto;
    }
    .ov-image-caption {
      display: block;
      text-align: center;
      font-size: 9.5pt;
      color: #64748b;
      margin-top: 4pt;
      margin-bottom: 10pt;
    }
    .katex {
      font-size: 1.1em;
      font-family: 'KaTeX_Main', 'Cambria Math', 'Times New Roman', serif;
    }
    .ov-katex-block {
      text-align: center;
      margin: 12pt 0;
      page-break-inside: avoid;
    }
    .ov-katex-inline {
      display: inline-block;
      vertical-align: middle;
    }
    .ov-callout {
      border-left: 3.5pt solid #3b82f6;
      background-color: #f8fafc;
      padding: 8pt 12pt;
      margin: 10pt 0;
    }
    .ov-callout-note { border-left-color: #0284c7; background-color: #f0f9ff; }
    .ov-callout-tip { border-left-color: #10b981; background-color: #f0fdf4; }
    .ov-callout-important { border-left-color: #8b5cf6; background-color: #f5f3ff; }
    .ov-callout-warning { border-left-color: #f59e0b; background-color: #fffbeb; }
    .ov-callout-caution { border-left-color: #ef4444; background-color: #fef2f2; }
    .markdown-diagram, .markdown-code-block, .ov-table-wrapper, .ov-katex-block {
      page-break-inside: avoid;
    }
  </style>
</head>
<body>
  <div class="Section1">
    ${clone.innerHTML}
  </div>
</body>
</html>`;
}

/**
 * 导出为原生 Microsoft Word 兼容格式 (.doc)
 * 内置 Office MSO 专有命名空间与排版样式，自动将 Mermaid/Graphviz/PlantUML SVG 转换为高清内嵌图片
 */
export async function exportToWordDocument(documentTitle: string, container: HTMLElement): Promise<void> {
  const wordHtml = await buildWordDocumentHtml(documentTitle, container);
  const blob = new Blob([wordHtml], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const cleanName = documentTitle.replace(/\.(md|markdown|puml|svg)$/i, '');
  a.download = `${cleanName}.doc`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * 构建单文件高保真离线 HTML（供导出下载与插件外置打印复用）
 * 完整内联 KaTeX 公式、已渲染图表 SVG、代码高亮以及印刷打印样式
 */
export function buildPortableHtml(documentTitle: string, container: HTMLElement): string {
  const clone = container.cloneNode(true) as HTMLElement;
  cleanInteractiveElements(clone);
  const safeTitle = documentTitle.replace(/[<>&"]/g, '');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle}</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/katex.min.css">
  <style>
    :root {
      color-scheme: light;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      line-height: 1.7;
      max-width: 900px;
      margin: 40px auto;
      padding: 0 24px;
      color: #1e293b;
      background: #ffffff;
    }
    h1, h2, h3, h4, h5, h6 {
      color: #0f172a;
      font-weight: 600;
      margin-top: 1.6em;
      margin-bottom: 0.6em;
      line-height: 1.35;
    }
    h1 { font-size: 2em; border-bottom: 1px solid #e2e8f0; padding-bottom: 0.3em; }
    h2 { font-size: 1.5em; border-bottom: 1px solid #f1f5f9; padding-bottom: 0.25em; }
    h3 { font-size: 1.25em; }
    p { margin: 0.8em 0; }
    /* 代码块：保留行号 gutter 横向布局，字号/行高与正文对齐，禁止换行错位 */
    .markdown-code-block {
      background: #f8fafc;
      color: #0f172a;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      margin: 16px 0;
      overflow: hidden;
    }
    .markdown-code-block .code-block-body {
      display: flex;
      align-items: stretch;
      background: #f8fafc;
    }
    .markdown-code-block .code-line-gutter {
      flex-shrink: 0;
      min-width: 2.4em;
      padding: 14px 10px 14px 12px;
      text-align: right;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.85em;
      line-height: 1.55;
      color: #94a3b8;
      background: #f1f5f9;
      border-right: 1px solid #e2e8f0;
      white-space: pre;
      user-select: none;
    }
    .markdown-code-block .code-line-number {
      font-size: inherit;
      line-height: 1.55;
      height: 1.55em;
    }
    .markdown-code-block .code-line-body,
    .markdown-code-block pre {
      flex: 1 1 auto;
      margin: 0;
      padding: 14px 16px;
      background: transparent;
      border: none;
      border-radius: 0;
      overflow-x: auto;
      white-space: pre;
      word-break: normal;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.85em;
      line-height: 1.55;
      color: #0f172a;
    }
    pre:not(.code-line-body) {
      background: #f8fafc;
      color: #0f172a;
      border: 1px solid #e2e8f0;
      padding: 16px;
      border-radius: 8px;
      overflow-x: auto;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.9em;
      line-height: 1.55;
    }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.9em;
      background: #f1f5f9;
      padding: 2px 6px;
      border-radius: 4px;
      color: #0f172a;
    }
    pre code {
      background: transparent;
      padding: 0;
      font-size: inherit;
      line-height: inherit;
    }
    .ov-table-sort-icon {
      display: none !important;
    }
    table {
      border-collapse: collapse;
      width: 100%;
      margin: 20px 0;
      break-inside: auto;
    }
    thead {
      display: table-header-group;
    }
    tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 8px 14px;
      text-align: left;
    }
    th {
      background: #f1f5f9;
      font-weight: 600;
      cursor: default;
    }
    tr:nth-child(even) td {
      background: #f8fafc;
    }
    .ov-table-block, .ov-table-wrapper {
      margin: 18px 0;
      width: 100%;
      overflow: visible;
      break-inside: auto;
    }
    blockquote {
      border-left: 4px solid #3b82f6;
      margin: 16px 0;
      padding: 8px 16px;
      background: #eff6ff;
      color: #1e40af;
      border-radius: 0 6px 6px 0;
    }
    /* =========================================================
       Callout / GitHub Alerts
       ========================================================= */
    .ov-callout {
      margin: 16px 0;
      padding: 12px 16px;
      border-radius: 8px;
      border: 1px solid var(--callout-border, rgba(59, 130, 246, 0.25));
      border-left: 4px solid var(--callout-color, #3b82f6);
      background: var(--callout-bg, #eff6ff);
      break-inside: avoid;
      page-break-inside: avoid;
      box-sizing: border-box;
    }
    .ov-callout-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 600;
      font-size: 14px;
      color: var(--callout-color, #3b82f6);
      line-height: 1.45;
      margin-bottom: 6px;
    }
    .ov-callout-title-left {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .ov-callout-icon {
      flex-shrink: 0;
      stroke: var(--callout-color, #3b82f6);
      width: 18px;
      height: 18px;
    }
    .ov-callout-body {
      font-size: 14px;
      line-height: 1.65;
      color: #1e293b;
    }
    .ov-callout-body > :first-child { margin-top: 0; }
    .ov-callout-body > :last-child { margin-bottom: 0; }
    .ov-callout-note { --callout-color: #2563eb; --callout-border: #bfdbfe; --callout-bg: #eff6ff; }
    .ov-callout-tip { --callout-color: #059669; --callout-border: #a7f3d0; --callout-bg: #ecfdf5; }
    .ov-callout-important { --callout-color: #7c3aed; --callout-border: #ddd6fe; --callout-bg: #f5f3ff; }
    .ov-callout-warning { --callout-color: #d97706; --callout-border: #fde68a; --callout-bg: #fffbeb; }
    .ov-callout-caution { --callout-color: #dc2626; --callout-border: #fecaca; --callout-bg: #fef2f2; }
    .ov-callout-success { --callout-color: #16a34a; --callout-border: #bbf7d0; --callout-bg: #f0fdf4; }
    .ov-callout-question { --callout-color: #0891b2; --callout-border: #a5f3fc; --callout-bg: #ecfeff; }
    .ov-callout-example { --callout-color: #4f46e5; --callout-border: #c7d2fe; --callout-bg: #eef2ff; }
    .ov-callout-quote { --callout-color: #475569; --callout-border: #cbd5e1; --callout-bg: #f8fafc; }

    /* =========================================================
       Card Grids & Single Cards
       ========================================================= */
    .ov-card-grid-container {
      margin: 20px 0;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .ov-card-grid-header, .ov-card-single-header {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 15px;
      font-weight: 600;
      color: #0f172a;
      margin-bottom: 12px;
      padding-bottom: 8px;
      border-bottom: 1px solid #e2e8f0;
    }
    .ov-card-grid-title-left, .ov-card-single-title-left {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .ov-card-grid-body > ul, .ov-card-grid-body > ol {
      display: grid;
      grid-template-columns: repeat(var(--ov-card-cols, 2), minmax(0, 1fr));
      gap: 14px;
      list-style: none !important;
      padding: 0 !important;
      margin: 0 !important;
    }
    .ov-card-grid-body > ul > li, .ov-card-grid-body > ol > li, .ov-card-single {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #f8fafc;
      padding: 14px 16px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .ov-card-single {
      margin: 16px 0;
    }

    /* =========================================================
       Tabs Group
       ========================================================= */
    .ov-tab-group {
      margin: 20px 0;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
      overflow: hidden;
    }
    .ov-tab-header-wrap {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      background: #f8fafc;
      border-bottom: 1px solid #cbd5e1;
      padding: 8px 14px;
    }
    .ov-tab-group-title {
      font-size: 13.5px;
      font-weight: 600;
      color: #334155;
    }
    .ov-tab-panels {
      padding: 14px 18px;
    }
    .ov-tab-panel {
      display: block;
      margin-bottom: 12px;
    }
    .ov-tab-panel:not(:last-child) {
      border-bottom: 1px dashed #e2e8f0;
      padding-bottom: 12px;
    }
    .ov-tab-print-badge {
      margin-bottom: 8px;
    }
    .ov-tab-print-tag {
      display: inline-block;
      font-size: 11px;
      font-weight: 700;
      color: #2563eb;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 4px;
      padding: 2px 8px;
    }

    /* =========================================================
       Steps Guide & Timeline
       ========================================================= */
    .ov-steps-container, .ov-timeline-container {
      margin: 20px 0;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #ffffff;
      padding: 18px 20px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .ov-steps-header, .ov-timeline-header {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 15px;
      font-weight: 600;
      color: #0f172a;
      margin-bottom: 16px;
      padding-bottom: 8px;
      border-bottom: 1px solid #e2e8f0;
    }
    .ov-steps-body > ol, .ov-steps-body > ul {
      list-style: none !important;
      padding-left: 0 !important;
      margin: 0 !important;
      counter-reset: ov-step-counter;
      position: relative;
    }
    .ov-steps-body > ol > li, .ov-steps-body > ul > li {
      position: relative;
      counter-increment: ov-step-counter;
      padding-left: 42px !important;
      margin-bottom: 18px !important;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .ov-steps-body > ol > li:last-child, .ov-steps-body > ul > li:last-child {
      margin-bottom: 0 !important;
    }
    .ov-steps-body > ol > li::before, .ov-steps-body > ul > li::before {
      content: counter(ov-step-counter);
      position: absolute;
      left: 0;
      top: 0;
      width: 28px;
      height: 28px;
      border-radius: 50%;
      background: #2563eb;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      font-weight: 700;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .ov-steps-body > ol > li::after, .ov-steps-body > ul > li::after {
      content: '';
      position: absolute;
      left: 13px;
      top: 28px;
      bottom: -16px;
      width: 2px;
      background: #cbd5e1;
    }
    .ov-steps-body > ol > li:last-child::after, .ov-steps-body > ul > li:last-child::after {
      display: none;
    }

    .ov-timeline-body > ul, .ov-timeline-body > ol {
      list-style: none !important;
      padding-left: 0 !important;
      margin: 0 !important;
      position: relative;
    }
    .ov-timeline-body > ul > li, .ov-timeline-body > ol > li {
      position: relative;
      padding-left: 30px !important;
      margin-bottom: 18px !important;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .ov-timeline-body > ul > li:last-child, .ov-timeline-body > ol > li:last-child {
      margin-bottom: 0 !important;
    }
    .ov-timeline-body > ul > li::before, .ov-timeline-body > ol > li::before {
      content: '';
      position: absolute;
      left: 2px;
      top: 6px;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #7c3aed;
      border: 2px solid #ffffff;
      box-shadow: 0 0 0 2px #7c3aed;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .ov-timeline-body > ul > li::after, .ov-timeline-body > ol > li::after {
      content: '';
      position: absolute;
      left: 6px;
      top: 16px;
      bottom: -16px;
      width: 2px;
      background: #cbd5e1;
    }
    .ov-timeline-body > ul > li:last-child::after, .ov-timeline-body > ol > li:last-child::after {
      display: none;
    }

    /* =========================================================
       Compare, Metrics, FAQ, Quotes, Banner
       ========================================================= */
    .ov-compare-container, .ov-metrics-container, .ov-faq-container, .ov-quotes-container, .ov-banner-container {
      margin: 20px 0;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #ffffff;
      padding: 18px 20px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .ov-compare-header, .ov-metrics-header, .ov-faq-header, .ov-quotes-header, .ov-banner-header {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 15px;
      font-weight: 600;
      color: #0f172a;
      margin-bottom: 14px;
      padding-bottom: 8px;
      border-bottom: 1px solid #e2e8f0;
    }
    .ov-compare-body > ul, .ov-compare-body > ol {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      list-style: none !important;
      padding: 0 !important;
      margin: 0 !important;
    }
    .ov-compare-body > ul > li, .ov-compare-body > ol > li {
      padding: 14px 16px;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .ov-compare-body > ul > li:first-child, .ov-compare-body > ol > li:first-child {
      border-top: 3px solid #e11d48;
    }
    .ov-compare-body > ul > li:nth-child(2), .ov-compare-body > ol > li:nth-child(2) {
      border-top: 3px solid #059669;
    }

    .ov-metrics-body > ul, .ov-metrics-body > ol {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
      list-style: none !important;
      padding: 0 !important;
      margin: 0 !important;
    }
    .ov-metrics-body > ul > li, .ov-metrics-body > ol > li {
      padding: 14px;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      text-align: center;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .ov-metrics-body > ul > li strong, .ov-metrics-body > ol > li strong,
    .ov-metrics-body > ul > li b, .ov-metrics-body > ol > li b {
      display: block;
      font-size: 1.6rem;
      font-weight: 800;
      color: #059669;
      line-height: 1.2;
      margin-bottom: 4px;
    }

    .ov-faq-item {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      background: #f8fafc;
      margin-bottom: 10px;
      overflow: hidden;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .ov-faq-q {
      display: flex;
      align-items: center;
      padding: 10px 14px;
      font-weight: 600;
      font-size: 13.5px;
      color: #0f172a;
      background: #f1f5f9;
      border-bottom: 1px solid #e2e8f0;
    }
    .ov-faq-a {
      padding: 10px 14px;
      font-size: 13.5px;
      line-height: 1.6;
      color: #334155;
    }

    .ov-quotes-body > ul > li, .ov-quotes-body > ol > li {
      padding: 14px 16px;
      border-left: 4px solid #6366f1;
      background: #f8fafc;
      font-style: italic;
      margin-bottom: 10px;
      border-radius: 0 6px 6px 0;
    }
    .ov-banner-container {
      border: 1px solid #93c5fd;
      border-radius: 10px;
      background: #eff6ff;
    }

    /* =========================================================
       Prism Syntax Token Styling
       ========================================================= */
    .token.comment, .token.prolog, .token.doctype, .token.cdata { color: #64748b; font-style: italic; }
    .token.punctuation { color: #475569; }
    .token.property, .token.tag, .token.boolean, .token.number, .token.constant, .token.symbol { color: #ea580c; }
    .token.selector, .token.attr-name, .token.string, .token.char, .token.builtin { color: #16a34a; }
    .token.operator, .token.entity, .token.url, .language-css .token.string, .style .token.string { color: #0284c7; }
    .token.atrule, .token.attr-value, .token.keyword { color: #2563eb; font-weight: 600; }
    .token.function, .token.class-name { color: #7c3aed; }
    .token.regex, .token.important, .token.variable { color: #e11d48; }

    /* OKF Header Card */
    #okf-header-card {
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      background: #f8fafc;
      padding: 18px 22px;
      margin-bottom: 24px;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    img, svg {
      max-width: 100%;
      width: auto;
      height: auto;
      object-fit: contain;
      display: block;
      margin: 16px auto;
    }
    hr {
      border: none;
      border-top: 1px solid #e2e8f0;
      margin: 32px 0;
    }
    .markdown-diagram {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 16px;
      margin: 20px 0;
      background: #ffffff;
      display: block;
      text-align: center;
      overflow: visible;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .diagram-canvas,
    .diagram-canvas-inner,
    .markdown-diagram-svg-canvas {
      width: 100% !important;
      max-width: 100% !important;
      height: auto !important;
      max-height: none !important;
      overflow: visible !important;
      transform: none !important;
    }
    .ov-katex-block {
      display: flex;
      justify-content: center;
      margin: 16px 0;
      overflow-x: auto;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .ov-footnote-ref {
      font-size: 0.75em;
      vertical-align: super;
    }
    .ov-footnotes {
      margin-top: 2rem;
      padding-top: 1rem;
      border-top: 1px solid #e2e8f0;
    }
    .ov-footnotes-title {
      font-size: 1rem;
      margin: 0 0 0.75rem;
    }
    .ov-footnote-backref {
      text-decoration: none;
      margin-left: 0.25rem;
    }
    .ov-wiki-link {
      color: #0284c7;
      text-decoration: none;
      border-bottom: 1px dashed #7dd3fc;
    }
    .ov-wiki-embed {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      margin: 16px 0;
      overflow: hidden;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .ov-wiki-embed-header {
      padding: 8px 12px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      font-weight: 600;
    }
    .ov-wiki-embed-body {
      padding: 12px;
      font-size: 0.9em;
    }
    .ov-wiki-embed-preview {
      white-space: pre-wrap;
      margin: 0;
      font-family: inherit;
    }
    .ov-deflist {
      margin: 1rem 0;
    }
    .ov-deflist > dt {
      font-weight: 650;
      margin-top: 0.75rem;
    }
    .ov-deflist > dd {
      margin-left: 1.1rem;
      padding-left: 0.5rem;
      border-left: 2px solid #7dd3fc;
    }
    .page-break, .page-break-print-divider, .print-pagebreak {
      display: block !important;
      height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      border: none !important;
      page-break-after: always !important;
      break-after: page !important;
    }
    @media print {
      @page {
        size: A4;
        margin: 18mm 15mm;
      }
      *, *::before, *::after {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      body {
        max-width: 100%;
        margin: 0;
        padding: 0;
      }
      details {
        display: block !important;
      }
      details > summary {
        pointer-events: none !important;
      }
      details > summary ~ * {
        display: block !important;
      }
      .markdown-diagram, .markdown-code-block, .ov-table-wrapper, .ov-table-block, table, img, blockquote,
      .ov-callout, .ov-card-grid-container, .ov-card-single, .ov-tab-group, .ov-steps-container,
      .ov-timeline-container, .ov-compare-container, .ov-metrics-container, .ov-faq-container,
      .ov-quotes-container, .ov-banner-container, #okf-header-card {
        break-inside: avoid !important;
        page-break-inside: avoid !important;
      }
      h1, h2, h3, h4, h5, h6 {
        break-after: avoid !important;
        page-break-after: avoid !important;
      }
      .ov-table-sort-icon {
        display: none !important;
      }
      .markdown-diagram, .diagram-canvas, .diagram-canvas-inner, .markdown-diagram-svg-canvas {
        height: auto !important;
        max-height: none !important;
        overflow: visible !important;
        transform: none !important;
      }
      img, svg {
        max-width: 100% !important;
        max-height: 245mm !important;
        width: auto !important;
        height: auto !important;
        object-fit: contain !important;
      }
      .ov-table-block-footer,
      .table-block-footer,
      .ov-col-resizer,
      .diagram-compact-trigger,
      .diagram-node-link-badge,
      .ov-external-badge-wrapper,
      .ov-external-diagram-badge-pill,
      .ov-clipboard-ignore,
      [data-clipboard-ignore],
      .markdown-lazy-placeholder,
      .no-print {
        display: none !important;
      }
    }
  </style>
</head>
<body>
  ${clone.innerHTML}
</body>
</html>`;
}

/**
 * 导出为单文件高保真离线 HTML
 */
export function exportToPortableHtml(documentTitle: string, container: HTMLElement): void {
  const html = buildPortableHtml(documentTitle, container);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const cleanName = documentTitle.replace(/\.(md|markdown|puml|svg)$/i, '');
  a.download = `${cleanName}.html`;
  a.click();
  URL.revokeObjectURL(url);
}
