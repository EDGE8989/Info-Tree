import { create } from 'zustand';
import type { NodeData } from '../types';

interface UIState {
  selectedNode: NodeData | null;
  searchQuery: string;
  filterNodeTypeId: number | null;
  filterTag: string | null;
  focusMode: boolean;
  treeMode: 'hierarchical' | 'cross-linked' | 'dynamic';
  collapsedNodes: Set<number>;
  connectingSourceNodeId: number | null;
  
  setSelectedNode: (node: NodeData | null) => void;
  setSearchQuery: (query: string) => void;
  setFilterNodeTypeId: (typeId: number | null) => void;
  setFilterTag: (tag: string | null) => void;
  setFocusMode: (mode: boolean) => void;
  setTreeMode: (mode: 'hierarchical' | 'cross-linked' | 'dynamic') => void;
  toggleNodeCollapse: (nodeId: number) => void;
  isNodeCollapsed: (nodeId: number) => boolean;
  setConnectingSourceNodeId: (nodeId: number | null) => void;
  resetUI: () => void;
}

export const useUIStore = create<UIState>((set, get) => ({
  selectedNode: null,
  searchQuery: '',
  filterNodeTypeId: null,
  filterTag: null,
  focusMode: false,
  treeMode: 'hierarchical',
  collapsedNodes: new Set<number>(),
  connectingSourceNodeId: null,

  setSelectedNode: (node) => set({ selectedNode: node }),
  setSearchQuery: (query) => set({ searchQuery: query }),
  setFilterNodeTypeId: (typeId) => set({ filterNodeTypeId: typeId }),
  setFilterTag: (tag) => set({ filterTag: tag }),
  setFocusMode: (mode) => set({ focusMode: mode }),
  setTreeMode: (mode) => set({ treeMode: mode }),
  
  toggleNodeCollapse: (nodeId: number) => {
    set(state => {
      const next = new Set(state.collapsedNodes);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return { collapsedNodes: next };
    });
  },
  
  isNodeCollapsed: (nodeId: number) => {
    return get().collapsedNodes.has(nodeId);
  },

  setConnectingSourceNodeId: (nodeId) => set({ connectingSourceNodeId: nodeId }),
  
  resetUI: () => set({
    selectedNode: null,
    searchQuery: '',
    filterNodeTypeId: null,
    filterTag: null,
    focusMode: false,
    collapsedNodes: new Set<number>(),
    connectingSourceNodeId: null
  })
}));
