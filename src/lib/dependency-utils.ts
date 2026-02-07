// Phase dependency utilities

export type Phase = {
  id: number;
  status: string;
  dependencies: number[];
  name: string;
  phaseNumber: number;
  weekStart: number;
  weekEnd: number;
};

/**
 * Checks if a phase is blocked by any incomplete dependency.
 * A phase is blocked if any of its dependency phases have a status other than "complete".
 */
export function isPhaseBlocked(phase: Phase, allPhases: Phase[]): boolean {
  if (!phase.dependencies || phase.dependencies.length === 0) return false;

  const phaseMap = new Map(allPhases.map((p) => [p.id, p]));

  return phase.dependencies.some((depId) => {
    const dep = phaseMap.get(depId);
    return dep && dep.status !== "complete";
  });
}

/**
 * Returns the list of phases that are blocking the given phase.
 * A blocking phase is one that is listed as a dependency and is not yet "complete".
 */
export function getBlockingPhases(phase: Phase, allPhases: Phase[]): Phase[] {
  if (!phase.dependencies || phase.dependencies.length === 0) return [];

  const phaseMap = new Map(allPhases.map((p) => [p.id, p]));

  return phase.dependencies
    .map((depId) => phaseMap.get(depId))
    .filter((dep): dep is Phase => dep !== undefined && dep.status !== "complete");
}

/**
 * Validates that adding the given set of dependencies to phaseId would not
 * create a cycle in the dependency graph.
 * Returns true if no cycle would be created (i.e. the configuration is valid).
 */
export function validateNoCycles(
  phaseId: number,
  deps: number[],
  allPhases: Phase[]
): boolean {
  // Build a dependency graph including the proposed change
  const graph = new Map<number, number[]>();

  for (const phase of allPhases) {
    if (phase.id === phaseId) {
      graph.set(phase.id, [...deps]);
    } else {
      graph.set(phase.id, [...(phase.dependencies || [])]);
    }
  }

  // DFS cycle detection from phaseId: walk the dependency chain
  // and check if we ever reach phaseId again
  const visited = new Set<number>();
  const stack = new Set<number>();

  function hasCycle(nodeId: number): boolean {
    if (stack.has(nodeId)) return true;
    if (visited.has(nodeId)) return false;

    visited.add(nodeId);
    stack.add(nodeId);

    const neighbors = graph.get(nodeId) || [];
    for (const neighbor of neighbors) {
      if (hasCycle(neighbor)) return true;
    }

    stack.delete(nodeId);
    return false;
  }

  // Check every node for cycles since adding deps to phaseId
  // could create a cycle involving any part of the graph
  for (const phase of allPhases) {
    visited.clear();
    stack.clear();
    if (hasCycle(phase.id)) return false;
  }

  return true;
}

/**
 * Returns phases sorted in topological order based on their dependencies.
 * Phases with no dependencies come first.
 * Falls back to phaseNumber ordering for phases at the same depth.
 */
export function topologicalSort(phases: Phase[]): Phase[] {
  const phaseMap = new Map(phases.map((p) => [p.id, p]));
  const inDegree = new Map<number, number>();
  const adjList = new Map<number, number[]>();

  // Initialize
  for (const phase of phases) {
    inDegree.set(phase.id, 0);
    adjList.set(phase.id, []);
  }

  // Build adjacency: if B depends on A, then A -> B (A must come before B)
  for (const phase of phases) {
    const deps = phase.dependencies || [];
    for (const depId of deps) {
      if (phaseMap.has(depId)) {
        adjList.get(depId)!.push(phase.id);
        inDegree.set(phase.id, (inDegree.get(phase.id) || 0) + 1);
      }
    }
  }

  // Kahn's algorithm with secondary sort by phaseNumber
  const queue: Phase[] = [];
  for (const phase of phases) {
    if (inDegree.get(phase.id) === 0) {
      queue.push(phase);
    }
  }
  queue.sort((a, b) => a.phaseNumber - b.phaseNumber);

  const result: Phase[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    result.push(current);

    const neighbors = adjList.get(current.id) || [];
    for (const neighborId of neighbors) {
      const newDegree = (inDegree.get(neighborId) || 1) - 1;
      inDegree.set(neighborId, newDegree);
      if (newDegree === 0) {
        const neighborPhase = phaseMap.get(neighborId)!;
        // Insert sorted by phaseNumber
        const insertIdx = queue.findIndex(
          (q) => q.phaseNumber > neighborPhase.phaseNumber
        );
        if (insertIdx === -1) {
          queue.push(neighborPhase);
        } else {
          queue.splice(insertIdx, 0, neighborPhase);
        }
      }
    }
  }

  // If there are cycles (shouldn't happen in valid data), append remaining phases
  if (result.length < phases.length) {
    const resultIds = new Set(result.map((p) => p.id));
    const remaining = phases
      .filter((p) => !resultIds.has(p.id))
      .sort((a, b) => a.phaseNumber - b.phaseNumber);
    result.push(...remaining);
  }

  return result;
}
