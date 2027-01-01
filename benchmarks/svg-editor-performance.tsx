import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { createRuntime } from '../src/features/viewers/components/drivers/svg/core';
import { SvgV2Canvas } from '../src/features/viewers/components/drivers/svg/SvgV2Canvas';

type Sample = {
  nodeCount: number;
  importMs: number;
  commandMs: number;
  renderCommitMs: number;
  exportMs: number;
  outputKiB: number;
  longTasks: number;
  warnings: string;
};

function createSvg(nodeCount: number): string {
  const body: string[] = [];
  for (let i = 0; i < nodeCount; i++) {
    const x = (i % 100) * 8;
    const y = Math.floor(i / 100) * 8;
    body.push(`<rect x="${x}" y="${y}" width="6" height="6" fill="#${(i % 0xffffff).toString(16).padStart(6, '0')}" />`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${Math.max(600, Math.ceil(nodeCount / 100) * 8)}">${body.join('')}</svg>`;
}

function roundMs(value: number): number {
  return Math.round(value * 10) / 10;
}

function App() {
  const [nodeCount, setNodeCount] = useState(1000);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [status, setStatus] = useState('Ready');
  const longTaskCountRef = useRef(0);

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

  const run = async () => {
    setStatus(`Running ${nodeCount.toLocaleString()} nodes...`);
    const longTaskBaseline = longTaskCountRef.current;
    const runtime = createRuntime();
    const svg = createSvg(nodeCount);

    try {
      let startedAt = performance.now();
      const result = await runtime.loadFromSvg(svg);
      const importMs = roundMs(performance.now() - startedAt);
      const pathId = [...runtime.currentDocument.nodes.values()].find((node) => node.kind === 'Path')?.id;

      startedAt = performance.now();
      if (pathId) runtime.execute('object.move', { ids: [pathId], delta: { x: 1, y: 1 } });
      const commandMs = roundMs(performance.now() - startedAt);

      const mountNode = document.createElement('div');
      Object.assign(mountNode.style, {
        position: 'fixed',
        left: '-10000px',
        top: '0',
        width: '800px',
        height: '600px',
        visibility: 'hidden',
      });
      document.body.appendChild(mountNode);
      const root = createRoot(mountNode);

      startedAt = performance.now();
      flushSync(() => {
        root.render(
          <SvgV2Canvas
            document={runtime.currentDocument}
            selection={runtime.currentSelection}
            runtime={runtime}
            activeToolId={runtime.activeToolId}
          />,
        );
      });
      const renderCommitMs = roundMs(performance.now() - startedAt);
      root.unmount();
      mountNode.remove();

      startedAt = performance.now();
      const output = await runtime.exportToSvg();
      const exportMs = roundMs(performance.now() - startedAt);
      const sample: Sample = {
        nodeCount,
        importMs,
        commandMs,
        renderCommitMs,
        exportMs,
        outputKiB: roundMs(output.length / 1024),
        longTasks: longTaskCountRef.current - longTaskBaseline,
        warnings: result.warnings.join(' | ') || 'none',
      };
      setSamples((previous) => [...previous, sample]);
      setStatus(`Completed: ${nodeCount.toLocaleString()} nodes`);
    } catch (error) {
      setStatus(`Benchmark failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  return (
    <main className="benchmark-shell">
      <header className="benchmark-toolbar">
        <div>
          <strong>SVG editor browser benchmark</strong>
          <div className="benchmark-note">
            Measures the production import path, one document command, React canvas commit, and SVG export.
          </div>
        </div>
        <div className="benchmark-actions">
          <label>
            Nodes
            <select value={nodeCount} onChange={(event) => setNodeCount(Number(event.target.value))}>
              <option value={1000}>1,000</option>
              <option value={5000}>5,000</option>
              <option value={10000}>10,000</option>
            </select>
          </label>
          <button type="button" onClick={() => void run()}>Run benchmark</button>
          <button type="button" onClick={() => setSamples([])}>Clear results</button>
        </div>
        <div className="benchmark-status" aria-live="polite">{status}</div>
      </header>
      <section className="benchmark-results" aria-label="Benchmark results">
        <table>
          <thead>
            <tr>
              <th>Nodes</th>
              <th>Import (ms)</th>
              <th>One command (ms)</th>
              <th>Canvas commit (ms)</th>
              <th>Export (ms)</th>
              <th>Output (KiB)</th>
              <th>Long tasks</th>
              <th>Fallback warnings</th>
            </tr>
          </thead>
          <tbody>
            {samples.map((sample, index) => (
              <tr key={`${sample.nodeCount}-${index}`}>
                <td>{sample.nodeCount.toLocaleString()}</td>
                <td>{sample.importMs}</td>
                <td>{sample.commandMs}</td>
                <td>{sample.renderCommitMs}</td>
                <td>{sample.exportMs}</td>
                <td>{sample.outputKiB}</td>
                <td>{sample.longTasks}</td>
                <td>{sample.warnings}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="benchmark-note">
        Run under the same browser and device conditions when comparing revisions. Canvas commit measures synchronous React DOM commit only, not GPU paint or pointer-move frame rate. Warnings indicate a main-thread fallback; no warning may mean Worker DOMParser or WASM parsing.
      </p>
      <style>{`
        :root { color-scheme: light; font-family: system-ui, sans-serif; color: #172033; background: #eef2f8; }
        * { box-sizing: border-box; }
        body { margin: 0; }
        .benchmark-shell { min-height: 100vh; display: grid; align-content: start; gap: 8px; padding: 10px; }
        .benchmark-toolbar, .benchmark-results { background: white; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; }
        .benchmark-toolbar { display: grid; grid-template-columns: minmax(240px, 1fr) auto; align-items: center; gap: 8px 16px; }
        .benchmark-note, .benchmark-status { color: #475569; font-size: 12px; margin-top: 4px; }
        .benchmark-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
        button, select { border: 1px solid #94a3b8; border-radius: 5px; background: #f8fafc; padding: 6px 9px; color: #172033; cursor: pointer; }
        button:hover { background: #e2e8f0; }
        .benchmark-status { grid-column: 1 / -1; }
        .benchmark-results { overflow: auto; }
        table { border-collapse: collapse; width: 100%; font-size: 12px; }
        th, td { padding: 5px 8px; border-bottom: 1px solid #e2e8f0; text-align: left; white-space: nowrap; }
      `}</style>
    </main>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing benchmark root element');
createRoot(rootElement).render(<App />);
