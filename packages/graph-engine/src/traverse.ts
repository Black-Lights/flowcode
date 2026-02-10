import type { FlowEdge, FlowNode } from '@flowcode/types';
import { GraphValidationError } from '@flowcode/types';

// ============================================================
//  Topological Sort (Kahn's algorithm — BFS-based)
// ============================================================

/**
 * Returns nodes in topological execution order using Kahn's algorithm.
 * Source nodes (no incoming edges) are processed first.
 *
 * @param nodes - All nodes in the graph.
 * @param edges - All edges in the graph.
 * @returns Nodes sorted so every node appears after its dependencies.
 * @throws GraphValidationError if the graph contains cycles.
 */
export function topologicalSort(nodes: FlowNode[], edges: FlowEdge[]): FlowNode[] {
  if (nodes.length === 0) return [];

  const nodeMap = new Map<string, FlowNode>();
  for (const node of nodes) {
    nodeMap.set(node.id, node);
  }

  // Build adjacency list and in-degree count
  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const node of nodes) {
    inDegree.set(node.id, 0);
    adjacency.set(node.id, []);
  }

  for (const edge of edges) {
    // Only count edges between nodes that actually exist in our node list
    if (!nodeMap.has(edge.source) || !nodeMap.has(edge.target)) continue;

    const neighbors = adjacency.get(edge.source);
    if (neighbors) {
      neighbors.push(edge.target);
    }

    const currentDegree = inDegree.get(edge.target) ?? 0;
    inDegree.set(edge.target, currentDegree + 1);
  }

  // Start with nodes that have zero in-degree (source nodes)
  const queue: string[] = [];
  for (const [nodeId, degree] of inDegree) {
    if (degree === 0) {
      queue.push(nodeId);
    }
  }

  const sorted: FlowNode[] = [];

  while (queue.length > 0) {
    // Sort the queue for deterministic output (alphabetical node IDs)
    queue.sort();
    const current = queue.shift();
    if (current === undefined) break;
    const node = nodeMap.get(current);
    if (node) {
      sorted.push(node);
    }

    const neighbors = adjacency.get(current) ?? [];
    for (const neighbor of neighbors) {
      const deg = (inDegree.get(neighbor) ?? 0) - 1;
      inDegree.set(neighbor, deg);
      if (deg === 0) {
        queue.push(neighbor);
      }
    }
  }

  // If not all nodes were processed, the graph has cycles
  if (sorted.length !== nodes.length) {
    throw new GraphValidationError('Graph contains cycles and cannot be topologically sorted', {
      processedCount: sorted.length,
      totalCount: nodes.length,
    });
  }

  return sorted;
}

// ============================================================
//  Cycle Detection (DFS-based)
// ============================================================

/**
 * Detects cycles in the graph using DFS colouring.
 * Returns arrays of node IDs forming each cycle.
 * Empty array means the graph is a valid DAG.
 *
 * @param nodes - All nodes in the graph.
 * @param edges - All edges in the graph.
 * @returns An array of cycles, where each cycle is an array of node IDs.
 */
export function findCycles(nodes: FlowNode[], edges: FlowEdge[]): string[][] {
  if (nodes.length === 0) return [];

  const nodeIds = new Set(nodes.map((n) => n.id));

  // Build adjacency list
  const adjacency = new Map<string, string[]>();
  for (const node of nodes) {
    adjacency.set(node.id, []);
  }
  for (const edge of edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) continue;
    const neighbors = adjacency.get(edge.source);
    if (neighbors) {
      neighbors.push(edge.target);
    }
  }

  const WHITE = 0; // unvisited
  const GRAY = 1; // in current DFS path
  const BLACK = 2; // fully processed

  const color = new Map<string, number>();
  for (const node of nodes) {
    color.set(node.id, WHITE);
  }

  const parent = new Map<string, string | undefined>();
  const cycles: string[][] = [];

  function dfs(nodeId: string): void {
    color.set(nodeId, GRAY);

    const neighbors = adjacency.get(nodeId) ?? [];
    for (const neighbor of neighbors) {
      const neighborColor = color.get(neighbor) ?? WHITE;

      if (neighborColor === GRAY) {
        // Found a cycle — trace back from nodeId to neighbor
        const cycle: string[] = [neighbor];
        let current: string | undefined = nodeId;
        while (current !== undefined && current !== neighbor) {
          cycle.push(current);
          current = parent.get(current);
        }
        cycle.reverse();
        cycles.push(cycle);
      } else if (neighborColor === WHITE) {
        parent.set(neighbor, nodeId);
        dfs(neighbor);
      }
    }

    color.set(nodeId, BLACK);
  }

  // Run DFS from every unvisited node
  for (const node of nodes) {
    if (color.get(node.id) === WHITE) {
      parent.set(node.id, undefined);
      dfs(node.id);
    }
  }

  return cycles;
}

// ============================================================
//  Execution Order (with dependency metadata)
// ============================================================

/** A node with its direct dependency (predecessor) node IDs. */
export interface ExecutionStep {
  node: FlowNode;
  dependencies: string[];
}

/**
 * Returns the execution order with dependency metadata for each node.
 * Each entry includes the node and the IDs of its direct predecessors.
 *
 * @param nodes - All nodes in the graph.
 * @param edges - All edges in the graph.
 * @returns Ordered steps with dependency info.
 * @throws GraphValidationError if the graph contains cycles.
 */
export function getExecutionOrder(nodes: FlowNode[], edges: FlowEdge[]): ExecutionStep[] {
  const sorted = topologicalSort(nodes, edges);

  // Build a map of nodeId → direct predecessor IDs
  const predecessors = new Map<string, Set<string>>();
  for (const node of nodes) {
    predecessors.set(node.id, new Set());
  }
  for (const edge of edges) {
    const deps = predecessors.get(edge.target);
    if (deps) {
      deps.add(edge.source);
    }
  }

  return sorted.map((node) => ({
    node,
    dependencies: [...(predecessors.get(node.id) ?? [])],
  }));
}
