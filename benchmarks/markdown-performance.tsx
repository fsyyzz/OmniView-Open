import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useMarkdownAstPipeline } from '../src/features/viewers/hooks/useMarkdownAstPipeline';

type Sample = {
  label: string;
  durationMs: number;
  parsedBlocks: number;
  htmlBlocks: number;
  diagramBlocks: number;
  longTasks: number;
  heapUsedMiB: number | null;
};

type PendingSample = {
  label: string;
  marker: string;
  startedAt: number;
  longTaskBaseline: number;
};

const TARGET_LINES = 10_000;
const DIAGRAM_COUNT = 50;

function createBenchmarkMarkdown(revision: number): string {
  const lines: string[] = [];
  let diagramIndex = 0;

  while (lines.length < TARGET_LINES) {
    if (lines.length % 200 === 0 && diagramIndex < DIAGRAM_COUNT) {
      lines.push(
        `## Section ${diagramIndex + 1}`,
        `Representative long-document content for section ${diagramIndex + 1}.`,
        '```mermaid',
        'flowchart LR',
        `  start${diagramIndex} --> middle${diagramIndex} --> end${diagramIndex}`,
        '```'
      );
      diagramIndex++;
      continue;
    }

    lines.push(
      `Section detail line ${lines.length + 1}: words, inline \`code\`, and stable paragraph text used for a repeatable parsing workload.`
    );
  }

  lines[lines.length - 1] = `BENCHMARK_SENTINEL_REVISION_${revision}`;
  return lines.join('\n');
}

function formatMiB(bytes: number | undefined): number | null {
  return typeof bytes === 'number' ? Math.round((bytes / 1024 / 1024) * 10) / 10 : null;
}

function App() {
  const [content, setContent] = useState('');
  const [samples, setSamples] = useState<Sample[]>([]);
  const [status, setStatus] = useState('Ready');
  const [files] = useState<Array<{ name: string; content: string; extension: string }>>([]);
  const pendingRef = useRef<PendingSample | null>(null);
  const longTaskCountRef = useRef(0);
  const revisionRef = useRef(0);
  const contentRef = useRef('');
  contentRef.current = content;

  const { blocks, isRendering } = useMarkdownAstPipeline({
    content,
    files,
    locale: 'en-US',
    isDarkTheme: false,
  });

  useEffect(() => {
    if (!('PerformanceObserver' in window)) return;
    try {
      const observer = new PerformanceObserver((list) => {
        longTaskCountRef.current += list.getEntries().length;
      });
      observer.observe({ type: 'longtask', buffered: true });
      return () => observer.disconnect();
    } catch {
      setStatus('Long-task observation is unavailable in this browser.');
    }
  }, []);

  const finishSample = useCallback(() => {
    const pending = pendingRef.current;
    if (!pending || isRendering || blocks.length === 0) return;
    const markerFound = blocks.some(
      (block) => block.raw.includes(pending.marker) || block.renderedHtml?.includes(pending.marker)
    );
    if (!markerFound) return;

    pendingRef.current = null;
    requestAnimationFrame(() => {
      const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
      setSamples((previous) => [
        ...previous,
        {
          label: pending.label,
          durationMs: Math.round((performance.now() - pending.startedAt) * 10) / 10,
          parsedBlocks: blocks.length,
          htmlBlocks: blocks.filter((block) => block.type === 'html').length,
          diagramBlocks: blocks.filter((block) => block.type === 'mermaid').length,
          longTasks: longTaskCountRef.current - pending.longTaskBaseline,
          heapUsedMiB: formatMiB(memory?.usedJSHeapSize),
        },
      ]);
      setStatus(`${pending.label} completed`);
    });
  }, [blocks, isRendering]);

  useEffect(() => {
    finishSample();
  }, [finishSample]);

  const startSample = (label: string, nextContent: string) => {
    const marker = `BENCHMARK_SENTINEL_REVISION_${revisionRef.current}`;
    pendingRef.current = {
      label,
      marker,
      startedAt: performance.now(),
      longTaskBaseline: longTaskCountRef.current,
    };
    setStatus(`Running ${label}...`);
    setContent(nextContent);
  };

  const runInitial = () => {
    revisionRef.current = 1;
    startSample('10k lines / 50 diagrams: initial pipeline', createBenchmarkMarkdown(1));
  };

  const runSingleEdit = () => {
    if (!contentRef.current) {
      setStatus('Run the initial sample first.');
      return;
    }
    revisionRef.current++;
    const next = contentRef.current.replace(
      /BENCHMARK_SENTINEL_REVISION_\d+/,
      `BENCHMARK_SENTINEL_REVISION_${revisionRef.current}`
    );
    startSample('10k lines / one-line edit pipeline', next);
  };

  return (
    <main className="benchmark-shell">
      <header className="benchmark-toolbar">
        <div>
          <strong>Markdown pipeline browser benchmark</strong>
          <div className="benchmark-note">
            Measures the production AST hook on 10,000 lines / 50 Mermaid blocks; diagram mounting and asynchronous rendering are excluded.
          </div>
        </div>
        <div className="benchmark-actions">
          <button onClick={runInitial}>Run initial parse</button>
          <button onClick={runSingleEdit}>Measure one-line edit</button>
          <button onClick={() => setSamples([])}>Clear results</button>
        </div>
        <div className="benchmark-status" aria-live="polite">{status}</div>
      </header>
      <section className="benchmark-results" aria-label="Benchmark results">
        <table>
          <thead>
            <tr>
              <th>Sample</th>
              <th>Time (ms)</th>
              <th>Parsed blocks</th>
              <th>HTML blocks</th>
              <th>Mermaid blocks</th>
              <th>Long tasks</th>
              <th>Heap (MiB)</th>
            </tr>
          </thead>
          <tbody>
            {samples.map((sample, index) => (
              <tr key={`${sample.label}-${index}`}>
                <td>{sample.label}</td>
                <td>{sample.durationMs}</td>
                <td>{sample.parsedBlocks}</td>
                <td>{sample.htmlBlocks}</td>
                <td>{sample.diagramBlocks}</td>
                <td>{sample.longTasks}</td>
                <td>{sample.heapUsedMiB ?? 'n/a'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="benchmark-details" aria-label="Pipeline details">
        <div>Pipeline state: {isRendering ? 'rendering' : 'idle'}</div>
        <div>Current parsed blocks: {blocks.length}</div>
        <div>Current source lines: {content ? content.split('\n').length : 0}</div>
        <div className="benchmark-note">
          Use identical browser/device conditions for comparisons. Heap values are unavailable in browsers without the non-standard performance.memory API.
        </div>
      </section>
      <style>{`
        :root { color-scheme: light; font-family: system-ui, sans-serif; color: #172033; background: #eef2f8; }
        * { box-sizing: border-box; }
        body { margin: 0; }
        .benchmark-shell { min-height: 100vh; display: grid; align-content: start; gap: 8px; padding: 10px; }
        .benchmark-toolbar, .benchmark-results, .benchmark-details { background: white; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; }
        .benchmark-toolbar { display: grid; grid-template-columns: minmax(240px, 1fr) auto; align-items: center; gap: 8px 16px; }
        .benchmark-note, .benchmark-status { color: #475569; font-size: 12px; margin-top: 4px; }
        .benchmark-actions { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; }
        button { border: 1px solid #94a3b8; border-radius: 5px; background: #f8fafc; padding: 6px 9px; color: #172033; cursor: pointer; }
        button:hover { background: #e2e8f0; }
        .benchmark-status { grid-column: 1 / -1; }
        .benchmark-results { overflow: auto; }
        table { border-collapse: collapse; width: 100%; font-size: 12px; }
        th, td { padding: 5px 8px; border-bottom: 1px solid #e2e8f0; text-align: left; white-space: nowrap; }
        .benchmark-details { display: flex; gap: 8px 20px; flex-wrap: wrap; font-size: 12px; }
      `}</style>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
