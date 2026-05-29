import type { NodeData } from '../types';

interface TreeNode {
  id: number;
  node: NodeData;
  children: TreeNode[];
  width: number; // subtree width
}

export function computeTreeLayout(
  nodes: NodeData[],
  collapsedNodes: Set<number>
): { [key: number]: { x: number; y: number } } {
  // Find all roots
  const nodeMap = new Map<number, NodeData>();
  nodes.forEach(n => nodeMap.set(n.id, n));

  const parentToChildren = new Map<number | null, number[]>();
  nodes.forEach(n => {
    const list = parentToChildren.get(n.parent_id) || [];
    list.push(n.id);
    parentToChildren.set(n.parent_id, list);
  });

  const buildTree = (nodeId: number): TreeNode => {
    const node = nodeMap.get(nodeId)!;
    const childrenIds = collapsedNodes.has(nodeId) ? [] : (parentToChildren.get(nodeId) || []);
    const children = childrenIds.map(buildTree);
    return {
      id: nodeId,
      node,
      children,
      width: 0 // to be computed
    };
  };

  // Get all roots (nodes with no parent or nodes whose parent is not in the list)
  const roots = nodes
    .filter(n => !n.parent_id || !nodeMap.has(n.parent_id))
    .map(n => buildTree(n.id));

  const NODE_WIDTH = 220; // base horizontal size per node subtree
  const HORIZONTAL_GAP = 40;
  const VERTICAL_GAP = 140;

  // Pass 1: Compute subtree widths
  const computeWidth = (tn: TreeNode): number => {
    if (tn.children.length === 0) {
      tn.width = NODE_WIDTH;
      return NODE_WIDTH;
    }
    const childrenWidth = tn.children.reduce((acc, child) => acc + computeWidth(child) + HORIZONTAL_GAP, 0) - HORIZONTAL_GAP;
    tn.width = Math.max(NODE_WIDTH, childrenWidth);
    return tn.width;
  };

  roots.forEach(computeWidth);

  const positions: { [key: number]: { x: number; y: number } } = {};

  // Pass 2: Compute position coordinates
  const assignPositions = (tn: TreeNode, x: number, y: number) => {
    positions[tn.id] = { x, y };
    
    if (tn.children.length === 0) return;
    
    // Center children under parent
    let currentX = x - tn.width / 2;
    tn.children.forEach(child => {
      const childX = currentX + child.width / 2;
      assignPositions(child, childX, y + VERTICAL_GAP);
      currentX += child.width + HORIZONTAL_GAP;
    });
  };

  // Layout all roots side-by-side
  let rootOffset = 0;
  roots.forEach(root => {
    assignPositions(root, rootOffset + root.width / 2, 50);
    rootOffset += root.width + HORIZONTAL_GAP * 2;
  });

  return positions;
}
export default computeTreeLayout;
