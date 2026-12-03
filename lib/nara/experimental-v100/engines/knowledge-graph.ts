import { KnowledgeEdge, KnowledgeNode } from '../nara-types';

export class KnowledgeGraphEngine {
  private nodes: Map<string, KnowledgeNode> = new Map();
  private edges: KnowledgeEdge[] = [];

  constructor() {
    this.seedGarcilogaGraph();
  }

  private seedGarcilogaGraph(): void {
    const initialNodes: KnowledgeNode[] = [
      { id: 'garciloga_codezero', label: 'Garciloga/codezero', kind: 'module', domain: 'platform', description: 'Repositorio destino Next.js 16 + React 19 + TypeScript.' },
      { id: 'supabase_pg', label: 'Supabase PostgreSQL', kind: 'module', domain: 'data', description: 'Persistencia relacional con RLS multi-organización.' },
      { id: 'server_auth', label: 'Server Auth Session', kind: 'rule', domain: 'security', description: 'Identidad, rol y organización derivados exclusivamente de sesión verificada.' },
      { id: 'org_isolation', label: 'Org Memory Isolation', kind: 'constraint', domain: 'security', description: 'Prohibido compartir memorias o hechos entre organizaciones.' },
      { id: 'nara_neural', label: 'Nara Neural Engine', kind: 'module', domain: 'cognition', description: 'Evolución neuronal V73-V96 comparada contra línea base V72.' },
      { id: 'nara_semantic', label: 'Bilingual Semantic ES/EN', kind: 'module', domain: 'cognition', description: 'Resolución de sinónimos, paráfrasis y ambigüedad bilingüe.' },
      { id: 'nara_memory', label: 'Episodic & Semantic Memory', kind: 'module', domain: 'memory', description: 'Recuerdos temporales con procedencia, caducidad y consolidación.' },
      { id: 'nara_reasoning', label: 'Logic & Causal Engine', kind: 'module', domain: 'reasoning', description: 'Deducción, inducción, abducción y análisis contrafactual.' },
      { id: 'nara_metacog', label: 'Metacognition & Calibration', kind: 'module', domain: 'metacognition', description: 'Estimación ECE de incertidumbre, abstención y detección de errores.' },
      { id: 'human_approval', label: 'Human Supervision Gate', kind: 'rule', domain: 'governance', description: 'Validación humana obligatoria para autocorrecciones, objetivos y Despertar.' },
      { id: 'safety_kernel', label: 'Safety Kernel', kind: 'constraint', domain: 'security', description: 'Límites inmutables: sin auto-permisos, sin ejecución financiera autónoma.' },
      { id: 'awakening_v100', label: 'NARA AWAKENING V100', kind: 'process', domain: 'awakening', description: 'Ciclos cognitivos limitados, auditables e interrumpibles.' },
    ];
    for (const n of initialNodes) this.nodes.set(n.id, n);

    const initialEdges: KnowledgeEdge[] = [
      { id: 'e1', from: 'garciloga_codezero', to: 'supabase_pg', relation: 'depends_on', weight: 0.95 },
      { id: 'e2', from: 'garciloga_codezero', to: 'server_auth', relation: 'enforces', weight: 1.0 },
      { id: 'e3', from: 'server_auth', to: 'org_isolation', relation: 'enforces', weight: 1.0 },
      { id: 'e4', from: 'nara_semantic', to: 'nara_neural', relation: 'produces', weight: 0.92 },
      { id: 'e5', from: 'nara_neural', to: 'nara_reasoning', relation: 'produces', weight: 0.88 },
      { id: 'e6', from: 'nara_memory', to: 'org_isolation', relation: 'depends_on', weight: 1.0 },
      { id: 'e7', from: 'nara_reasoning', to: 'nara_metacog', relation: 'produces', weight: 0.9 },
      { id: 'e8', from: 'nara_metacog', to: 'human_approval', relation: 'depends_on', weight: 0.96 },
      { id: 'e9', from: 'awakening_v100', to: 'safety_kernel', relation: 'depends_on', weight: 1.0 },
      { id: 'e10', from: 'awakening_v100', to: 'human_approval', relation: 'enforces', weight: 1.0 },
      { id: 'e11', from: 'safety_kernel', to: 'server_auth', relation: 'depends_on', weight: 0.98 },
      { id: 'e12', from: 'nara_memory', to: 'nara_reasoning', relation: 'produces', weight: 0.87 },
    ];
    this.edges.push(...initialEdges);
  }

  addNode(node: KnowledgeNode): void {
    this.nodes.set(node.id, node);
  }

  addEdge(edge: KnowledgeEdge): void {
    if (!this.nodes.has(edge.from) || !this.nodes.has(edge.to)) {
      throw new Error(`KnowledgeGraph edge references missing node: ${edge.from} -> ${edge.to}`);
    }
    this.edges.push(edge);
  }

  getGraph(): { nodes: KnowledgeNode[]; edges: KnowledgeEdge[] } {
    return {
      nodes: Array.from(this.nodes.values()),
      edges: [...this.edges],
    };
  }

  findRelated(tokens: string[]): { matchedNodes: KnowledgeNode[]; adjacentEdges: KnowledgeEdge[] } {
    const tokenSet = new Set(tokens.map((t) => t.toLowerCase()));
    const matchedNodes = Array.from(this.nodes.values()).filter((n) => {
      const hay = `${n.id} ${n.label} ${n.domain} ${n.description}`.toLowerCase();
      for (const t of tokenSet) {
        if (t.length > 2 && hay.includes(t)) return true;
      }
      return false;
    });
    const matchedIds = new Set(matchedNodes.map((n) => n.id));
    const adjacentEdges = this.edges.filter((e) => matchedIds.has(e.from) || matchedIds.has(e.to));
    return { matchedNodes, adjacentEdges };
  }

  traceImpact(startNodeId: string, maxDepth = 3): string[] {
    const visited = new Set<string>([startNodeId]);
    const queue: Array<{ id: string; depth: number }> = [{ id: startNodeId, depth: 0 }];
    const impacted: string[] = [];

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (current.depth >= maxDepth) continue;
      for (const edge of this.edges) {
        if (edge.from === current.id && !visited.has(edge.to)) {
          visited.add(edge.to);
          impacted.push(edge.to);
          queue.push({ id: edge.to, depth: current.depth + 1 });
        }
        if (edge.to === current.id && !visited.has(edge.from)) {
          visited.add(edge.from);
          impacted.push(edge.from);
          queue.push({ id: edge.from, depth: current.depth + 1 });
        }
      }
    }
    return impacted;
  }
}
