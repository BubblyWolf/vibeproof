import type { CodeGraph, GraphNode, GraphEdge } from "../graph/types.js";

interface FileNode extends GraphNode {
  kind: "file";
}

interface SimulationNode {
  id: string;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  riskLevel: string;
  riskScore: number;
  loc: number;
  reasons: string[];
}

interface SimulationEdge {
  from: string;
  to: string;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

function escapeJsString(str: string): string {
  return str
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t");
}

function getRiskColor(level: string): string {
  switch (level) {
    case "high": return "#f85149";
    case "medium": return "#d29922";
    default: return "#3fb950";
  }
}

function getRiskLevel(node: GraphNode): string {
  return node.meta?.risk?.level ?? "low";
}

function getRiskScore(node: GraphNode): number {
  return node.meta?.risk?.score ?? 0;
}

function getRiskReasons(node: GraphNode): string[] {
  return node.meta?.risk?.reasons ?? [];
}

function getLoc(node: GraphNode): number {
  return node.loc ?? 0;
}

function getRadius(loc: number): number {
  return Math.max(6, Math.min(22, 6 + Math.sqrt(loc) * 0.5));
}

function basename(filePath: string): string {
  return filePath.replace(/\\/g, "/").split("/").pop() ?? filePath;
}

function dirname(filePath: string): string {
  const b = basename(filePath);
  return filePath.slice(0, -b.length).replace(/\/$/, "") || ".";
}

export function renderHtml(graph: CodeGraph): string {
  const fileNodes = graph.nodes.filter((n): n is FileNode => n.kind === "file");
  const importEdges = graph.edges.filter(e => e.kind === "imports");
  const functionNodes = graph.nodes.filter(n => n.kind === "function");
  const routeNodes = graph.nodes.filter(n => n.kind === "route");
  const definesEdges = graph.edges.filter(e => e.kind === "defines");

  const totalImports = graph.edges.filter(e => e.kind === "imports").length;
  const totalCalls = graph.edges.filter(e => e.kind === "calls").length;

  // Top 8 risk hotspots
  const hotspots = [...fileNodes]
    .sort((a, b) => getRiskScore(b) - getRiskScore(a))
    .slice(0, 8);

  // Build simulation data
  const simNodes: SimulationNode[] = fileNodes.map(n => ({
    id: n.id,
    name: n.name,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: getRadius(getLoc(n)),
    color: getRiskColor(getRiskLevel(n)),
    riskLevel: getRiskLevel(n),
    riskScore: getRiskScore(n),
    loc: getLoc(n),
    reasons: getRiskReasons(n),
  }));

  const simEdges: SimulationEdge[] = importEdges.map(e => ({
    from: e.from,
    to: e.to,
  }));

  // Functions per file
  const functionsByFile = new Map<string, string[]>();
  for (const edge of definesEdges) {
    const func = functionNodes.find(n => n.id === edge.to);
    if (!func) continue;
    const arr = functionsByFile.get(edge.from) ?? [];
    arr.push(func.name);
    functionsByFile.set(edge.from, arr);
  }

  // Import counts
  const importsOut = new Map<string, number>();
  const importsIn = new Map<string, number>();
  for (const edge of importEdges) {
    importsOut.set(edge.from, (importsOut.get(edge.from) ?? 0) + 1);
    importsIn.set(edge.to, (importsIn.get(edge.to) ?? 0) + 1);
  }

  // Encode data for JSON script
  const dataJson = JSON.stringify({
    nodes: simNodes,
    edges: simEdges,
    functionsByFile: Object.fromEntries(functionsByFile),
    importsOut: Object.fromEntries(importsOut),
    importsIn: Object.fromEntries(importsIn),
    allNodes: graph.nodes.map(n => ({
      id: n.id,
      kind: n.kind,
      name: n.name,
      file: n.file,
      line: n.line,
      loc: n.loc,
      exported: n.exported,
      meta: n.meta,
    })),
    allEdges: graph.edges.map(e => ({
      from: e.from,
      to: e.to,
      kind: e.kind,
      meta: e.meta,
    })),
  });

  const rootPath = escapeHtml(graph.root ?? ".");
  const generatedAt = escapeHtml(graph.generatedAt ?? new Date().toISOString());

  const hotspotRows = hotspots.map(h => {
    const reasons = getRiskReasons(h);
    const firstReason = reasons.length > 0 ? escapeHtml(reasons[0]) : "—";
    const level = getRiskLevel(h);
    const color = getRiskColor(level);
    return `          <div class="hotspot-row" data-id="${escapeHtml(h.id)}" onclick="selectNode('${escapeJsString(h.id)}')">
            <span class="hotspot-name">${escapeHtml(basename(h.name))}</span>
            <span class="badge" style="background:${color}">${level}</span>
            <span class="hotspot-score">${getRiskScore(h)}</span>
            <span class="hotspot-reason">${firstReason}</span>
          </div>`;
  }).join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>vibeproof — code map</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background: #0d1117;
      color: #c9d1d9;
      min-height: 100vh;
      overflow: hidden;
    }
    .header {
      background: #161b22;
      border-bottom: 1px solid #30363d;
      padding: 16px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
    }
    .header-left {
      display: flex;
      align-items: baseline;
      gap: 12px;
      flex-wrap: wrap;
    }
    .header h1 {
      font-size: 18px;
      font-weight: 600;
      color: #f0f6fc;
      letter-spacing: -0.3px;
    }
    .header-meta {
      font-size: 12px;
      color: #8b949e;
    }
    .chips {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .chip {
      background: #21262d;
      border: 1px solid #30363d;
      border-radius: 12px;
      padding: 4px 12px;
      font-size: 12px;
      color: #c9d1d9;
    }
    .chip strong {
      color: #f0f6fc;
    }
    .main {
      display: flex;
      height: calc(100vh - 65px);
    }
    .graph-area {
      flex: 1;
      position: relative;
      overflow: hidden;
    }
    .graph-area svg {
      width: 100%;
      height: 100%;
      cursor: grab;
    }
    .graph-area svg:active {
      cursor: grabbing;
    }
    .side-panel {
      width: 380px;
      min-width: 300px;
      background: #161b22;
      border-left: 1px solid #30363d;
      overflow-y: auto;
      padding: 20px;
    }
    .panel-section {
      margin-bottom: 24px;
    }
    .panel-section h2 {
      font-size: 14px;
      font-weight: 600;
      color: #f0f6fc;
      margin-bottom: 12px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .hotspot-row {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 12px;
      background: #0d1117;
      border: 1px solid #30363d;
      border-radius: 6px;
      margin-bottom: 8px;
      cursor: pointer;
      transition: border-color 0.15s;
      flex-wrap: wrap;
    }
    .hotspot-row:hover {
      border-color: #58a6ff;
    }
    .hotspot-name {
      font-size: 13px;
      font-weight: 500;
      color: #f0f6fc;
      flex: 1;
      min-width: 80px;
    }
    .badge {
      font-size: 11px;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: 10px;
      color: #fff;
      text-transform: uppercase;
      flex-shrink: 0;
    }
    .hotspot-score {
      font-size: 12px;
      color: #8b949e;
      min-width: 28px;
      text-align: right;
    }
    .hotspot-reason {
      font-size: 11px;
      color: #8b949e;
      width: 100%;
      margin-top: 2px;
      line-height: 1.4;
    }
    .selected-file {
      background: #0d1117;
      border: 1px solid #30363d;
      border-radius: 8px;
      padding: 16px;
    }
    .selected-file h3 {
      font-size: 14px;
      font-weight: 600;
      color: #f0f6fc;
      margin-bottom: 8px;
      word-break: break-all;
    }
    .selected-file .path {
      font-size: 12px;
      color: #8b949e;
      margin-bottom: 12px;
      word-break: break-all;
    }
    .selected-file .stats {
      display: flex;
      gap: 16px;
      margin-bottom: 12px;
      flex-wrap: wrap;
    }
    .stat {
      font-size: 12px;
    }
    .stat-label {
      color: #8b949e;
      margin-right: 4px;
    }
    .stat-value {
      color: #f0f6fc;
      font-weight: 500;
    }
    .reasons-list {
      margin-bottom: 16px;
    }
    .reasons-list h4 {
      font-size: 12px;
      color: #8b949e;
      margin-bottom: 6px;
    }
    .reasons-list ul {
      list-style: none;
      padding: 0;
    }
    .reasons-list li {
      font-size: 12px;
      color: #c9d1d9;
      padding: 4px 0;
      padding-left: 14px;
      position: relative;
    }
    .reasons-list li::before {
      content: "•";
      position: absolute;
      left: 0;
      color: #f85149;
    }
    .functions-list h4 {
      font-size: 12px;
      color: #8b949e;
      margin-bottom: 6px;
    }
    .functions-list ul {
      list-style: none;
      padding: 0;
      max-height: 200px;
      overflow-y: auto;
    }
    .functions-list li {
      font-size: 12px;
      color: #c9d1d9;
      padding: 3px 0;
      font-family: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace;
    }
    .empty-state {
      font-size: 13px;
      color: #8b949e;
      text-align: center;
      padding: 40px 20px;
    }
    .tooltip {
      position: absolute;
      background: #21262d;
      border: 1px solid #30363d;
      border-radius: 6px;
      padding: 8px 12px;
      font-size: 12px;
      color: #f0f6fc;
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.15s;
      z-index: 100;
      max-width: 280px;
      word-break: break-all;
    }
    .tooltip.visible {
      opacity: 1;
    }
    .node {
      cursor: pointer;
      transition: stroke-width 0.15s;
    }
    .node:hover {
      stroke: #f0f6fc;
      stroke-width: 2px;
    }
    .node.selected {
      stroke: #58a6ff;
      stroke-width: 3px;
    }
    .node.dimmed {
      opacity: 0.3;
    }
    .edge {
      stroke: #30363d;
      stroke-width: 1;
      transition: stroke 0.15s, stroke-width 0.15s;
    }
    .edge.highlight {
      stroke: #58a6ff;
      stroke-width: 2;
    }
    .edge.dimmed {
      opacity: 0.15;
    }
    .node-label {
      font-size: 11px;
      fill: #8b949e;
      pointer-events: none;
      text-anchor: middle;
    }
    .node-label.visible {
      fill: #c9d1d9;
    }
    @media (max-width: 800px) {
      .main { flex-direction: column; }
      .side-panel { width: 100%; height: 40%; min-width: auto; border-left: none; border-top: 1px solid #30363d; }
      .graph-area { height: 60%; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="header-left">
      <h1>vibeproof — code map</h1>
      <span class="header-meta">${rootPath} &middot; ${generatedAt}</span>
    </div>
    <div class="chips">
      <div class="chip"><strong>${fileNodes.length}</strong> files</div>
      <div class="chip"><strong>${functionNodes.length}</strong> functions</div>
      <div class="chip"><strong>${routeNodes.length}</strong> routes</div>
      <div class="chip"><strong>${totalImports}</strong> imports</div>
    </div>
  </div>
  <div class="main">
    <div class="graph-area" id="graphArea">
      <svg id="graphSvg"></svg>
      <div class="tooltip" id="tooltip"></div>
    </div>
    <div class="side-panel">
      <div class="panel-section">
        <h2>Risk hotspots</h2>
${hotspotRows || "        <p class=\"empty-state\">No risk data available</p>"}
      </div>
      <div class="panel-section" id="selectedPanel">
        <h2>Selected file</h2>
        <div class="empty-state" id="selectedEmpty">Click a node to view details</div>
        <div class="selected-file" id="selectedContent" style="display:none"></div>
      </div>
    </div>
  </div>

  <script type="application/json" id="data">${dataJson}</script>

  <script>
(function() {
  const data = JSON.parse(document.getElementById('data').textContent);
  const nodes = data.nodes;
  const edges = data.edges;
  const functionsByFile = data.functionsByFile || {};
  const importsOut = data.importsOut || {};
  const importsIn = data.importsIn || {};

  const svg = document.getElementById('graphSvg');
  const tooltip = document.getElementById('tooltip');
  const graphArea = document.getElementById('graphArea');
  const selectedContent = document.getElementById('selectedContent');
  const selectedEmpty = document.getElementById('selectedEmpty');

  let width = graphArea.clientWidth;
  let height = graphArea.clientHeight;
  let selectedId = null;
  let draggedNode = null;
  let dragOffsetX = 0;
  let dragOffsetY = 0;
  let hoverNode = null;
  let simulationRan = false;

  function resize() {
    width = graphArea.clientWidth;
    height = graphArea.clientHeight;
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);
    if (nodes.length > 0 && !simulationRan) {
      initPositions();
    }
  }
  resize();
  window.addEventListener('resize', resize);

  function initPositions() {
    const cx = width / 2;
    const cy = height / 2;
    const angleStep = (2 * Math.PI) / Math.max(nodes.length, 1);
    nodes.forEach((n, i) => {
      const angle = i * angleStep;
      const dist = Math.min(width, height) * 0.3;
      n.x = cx + Math.cos(angle) * dist;
      n.y = cy + Math.sin(angle) * dist;
      n.vx = 0;
      n.vy = 0;
    });
  }

  function runSimulation() {
    if (nodes.length === 0) return;
    initPositions();

    const repulsionK = 8000;
    const springK = 0.03;
    const springLength = 120;
    const gravityK = 0.005;
    const damping = 0.9;
    const maxTicks = 300;
    const centerX = width / 2;
    const centerY = height / 2;

    let tick = 0;
    let running = true;

    function step() {
      if (!running || tick >= maxTicks) {
        running = false;
        simulationRan = true;
        render();
        return;
      }

      // Repulsion
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i];
          const b = nodes[j];
          let dx = a.x - b.x;
          let dy = a.y - b.y;
          let dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const minDist = a.radius + b.radius + 10;
          if (dist < minDist) dist = minDist;
          const force = repulsionK / (dist * dist);
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          a.vx += fx;
          a.vy += fy;
          b.vx -= fx;
          b.vy -= fy;
        }
      }

      // Spring
      for (const e of edges) {
        const a = nodes.find(n => n.id === e.from);
        const b = nodes.find(n => n.id === e.to);
        if (!a || !b) continue;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const force = (dist - springLength) * springK;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }

      // Gravity + integration
      for (const n of nodes) {
        n.vx += (centerX - n.x) * gravityK;
        n.vy += (centerY - n.y) * gravityK;
        n.vx *= damping;
        n.vy *= damping;
        n.vx = Math.max(-50, Math.min(50, n.vx));
        n.vy = Math.max(-50, Math.min(50, n.vy));
        n.x += n.vx;
        n.y += n.vy;
        n.x = Math.max(n.radius, Math.min(width - n.radius, n.x));
        n.y = Math.max(n.radius, Math.min(height - n.radius, n.y));
      }

      tick++;
      if (tick % 3 === 0) {
        render();
        requestAnimationFrame(step);
      } else {
        step();
      }
    }

    step();
  }

  function render() {
    svg.innerHTML = '';

    const showLabels = nodes.length <= 30;

    // Edges
    for (const e of edges) {
      const a = nodes.find(n => n.id === e.from);
      const b = nodes.find(n => n.id === e.to);
      if (!a || !b) continue;

      const isHighlighted = selectedId && (a.id === selectedId || b.id === selectedId);
      const isDimmed = selectedId && !isHighlighted;

      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', a.x);
      line.setAttribute('y1', a.y);
      line.setAttribute('x2', b.x);
      line.setAttribute('y2', b.y);
      line.setAttribute('class', 'edge' + (isHighlighted ? ' highlight' : '') + (isDimmed ? ' dimmed' : ''));
      svg.appendChild(line);
    }

    // Nodes
    for (const n of nodes) {
      const isSelected = n.id === selectedId;
      const isConnected = selectedId && edges.some(e =>
        (e.from === selectedId && e.to === n.id) || (e.to === selectedId && e.from === n.id)
      );
      const isHighlighted = isSelected || isConnected;
      const isDimmed = selectedId && !isHighlighted;

      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('transform', 'translate(' + n.x + ',' + n.y + ')');
      g.setAttribute('class', 'node' + (isSelected ? ' selected' : '') + (isDimmed ? ' dimmed' : ''));

      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('r', n.radius);
      circle.setAttribute('fill', n.color);
      circle.setAttribute('stroke', '#30363d');
      circle.setAttribute('stroke-width', '1');
      g.appendChild(circle);

      if (showLabels || isHighlighted || hoverNode === n.id) {
        const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        label.setAttribute('class', 'node-label' + (isHighlighted ? ' visible' : ''));
        label.setAttribute('y', n.radius + 14);
        label.textContent = n.name;
        g.appendChild(label);
      }

      g.addEventListener('mousedown', function(ev) {
        draggedNode = n;
        const rect = svg.getBoundingClientRect();
        dragOffsetX = ev.clientX - rect.left - n.x;
        dragOffsetY = ev.clientY - rect.top - n.y;
        ev.preventDefault();
        selectNode(n.id);
      });

      g.addEventListener('mouseenter', function() {
        hoverNode = n.id;
        tooltip.textContent = n.name + ' (' + n.riskLevel + ' risk, score: ' + n.riskScore + ')';
        tooltip.classList.add('visible');
        render();
      });

      g.addEventListener('mouseleave', function() {
        hoverNode = null;
        tooltip.classList.remove('visible');
        render();
      });

      svg.appendChild(g);
    }
  }

  document.addEventListener('mousemove', function(ev) {
    if (!draggedNode) {
      if (hoverNode) {
        const rect = graphArea.getBoundingClientRect();
        tooltip.style.left = (ev.clientX - rect.left + 12) + 'px';
        tooltip.style.top = (ev.clientY - rect.top + 12) + 'px';
      }
      return;
    }
    const rect = svg.getBoundingClientRect();
    draggedNode.x = Math.max(draggedNode.radius, Math.min(width - draggedNode.radius, ev.clientX - rect.left - dragOffsetX));
    draggedNode.y = Math.max(draggedNode.radius, Math.min(height - draggedNode.radius, ev.clientY - rect.top - dragOffsetY));
    draggedNode.vx = 0;
    draggedNode.vy = 0;
    render();
  });

  document.addEventListener('mouseup', function() {
    draggedNode = null;
  });

  window.selectNode = function(id) {
    selectedId = id;
    const n = nodes.find(n => n.id === id);
    if (!n) {
      selectedContent.style.display = 'none';
      selectedEmpty.style.display = 'block';
      render();
      return;
    }

    selectedEmpty.style.display = 'none';
    selectedContent.style.display = 'block';

    const funcs = functionsByFile[id] || [];
    const outCount = importsOut[id] || 0;
    const inCount = importsIn[id] || 0;

    const reasonsHtml = n.reasons.length > 0
      ? '<ul>' + n.reasons.map(r => '<li>' + r.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</li>').join('') + '</ul>'
      : '<p style="font-size:12px;color:#8b949e;">No risk reasons</p>';

    const funcsHtml = funcs.length > 0
      ? '<ul>' + funcs.map(f => '<li>' + f.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</li>').join('') + '</ul>'
      : '<p style="font-size:12px;color:#8b949e;">No functions detected</p>';

    selectedContent.innerHTML =
      '<h3>' + n.name.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</h3>' +
      '<div class="path">' + n.name.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</div>' +
      '<div class="stats">' +
        '<div class="stat"><span class="stat-label">LOC:</span><span class="stat-value">' + n.loc + '</span></div>' +
        '<div class="stat"><span class="stat-label">Risk:</span><span class="stat-value" style="color:' + n.color + '">' + n.riskScore + ' (' + n.riskLevel + ')</span></div>' +
        '<div class="stat"><span class="stat-label">Imports out:</span><span class="stat-value">' + outCount + '</span></div>' +
        '<div class="stat"><span class="stat-label">Imports in:</span><span class="stat-value">' + inCount + '</span></div>' +
      '</div>' +
      '<div class="reasons-list"><h4>Risk reasons</h4>' + reasonsHtml + '</div>' +
      '<div class="functions-list"><h4>Functions defined</h4>' + funcsHtml + '</div>';

    // Highlight in hotspot list
    document.querySelectorAll('.hotspot-row').forEach(row => {
      if (row.dataset.id === id) {
        row.style.borderColor = '#58a6ff';
      } else {
        row.style.borderColor = '';
      }
    });

    render();
  };

  // Run simulation
  if (nodes.length > 0) {
    requestAnimationFrame(runSimulation);
  } else {
    svg.innerHTML = '<text x="50%" y="50%" text-anchor="middle" fill="#8b949e" font-size="14">No files to display</text>';
  }

  // Initial render for empty case
  if (nodes.length === 0) {
    render();
  }
})();
  </script>
</body>
</html>`;
}
