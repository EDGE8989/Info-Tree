import React, { useEffect, useMemo, useState } from 'react';
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  useReactFlow,
  MarkerType,
} from '@xyflow/react';
import type { Edge, Node as RFNode } from '@xyflow/react';
import { useTreeStore } from '../store/treeStore';
import { useUIStore } from '../store/uiStore';
import { computeTreeLayout } from '../utils/layout';
import CustomNode from './CustomNode';
import { 
  Maximize2, 
  Search, 
  Tag, 
  Filter, 
  Eye, 
  EyeOff, 
  Plus, 
  HelpCircle,
  X
} from 'lucide-react';

const nodeTypesMap = {
  custom: CustomNode
};

export const Canvas: React.FC = () => {
  const { activeProject, nodes, relationships, nodeTypes, createNode, updateNode, createRelationship, deleteRelationship } = useTreeStore();
  const { 
    selectedNode, 
    setSelectedNode, 
    searchQuery, 
    setSearchQuery,
    filterNodeTypeId, 
    setFilterNodeTypeId,
    filterTag, 
    setFilterTag,
    focusMode, 
    setFocusMode,
    treeMode, 
    setTreeMode,
    collapsedNodes,
    connectingSourceNodeId,
    setConnectingSourceNodeId
  } = useUIStore();

  const reactFlowInstance = useReactFlow();
  const [rfNodes, setRfNodes, onNodesChange] = useNodesState<RFNode>([]);
  const [rfEdges, setRfEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [searchOpen, setSearchOpen] = useState(false);

  // Get all unique tags from active project nodes
  const allTags = useMemo(() => {
    const tags = new Set<string>();
    nodes.forEach(n => n.tags?.forEach(t => tags.add(t)));
    return Array.from(tags);
  }, [nodes]);

  // Compute structure parent-child map for collapse logic
  const parentToChildren = useMemo(() => {
    const map = new Map<number | null, number[]>();
    nodes.forEach(n => {
      const list = map.get(n.parent_id) || [];
      list.push(n.id);
      map.set(n.parent_id, list);
    });
    return map;
  }, [nodes]);

  // Check if a node is hidden due to its parent being collapsed or focus mode
  const visibleNodesMap = useMemo(() => {
    const map = new Map<number, boolean>();
    
    // Focus mode filter
    let focusSubset: Set<number> | null = null;
    if (focusMode && selectedNode) {
      focusSubset = new Set<number>();
      // Keep only selectedNode and its descendants
      const collect = (id: number) => {
        focusSubset!.add(id);
        const children = parentToChildren.get(id) || [];
        children.forEach(collect);
      };
      collect(selectedNode.id);
      
      // Also add ancestors to keep path back to root
      let parentId = selectedNode.parent_id;
      while (parentId !== null) {
        focusSubset.add(parentId);
        const parent = nodes.find(n => n.id === parentId);
        parentId = parent ? parent.parent_id : null;
      }
    }

    const checkVisible = (nodeId: number): boolean => {
      if (focusSubset && !focusSubset.has(nodeId)) {
        return false;
      }
      
      const node = nodes.find(n => n.id === nodeId);
      if (!node) return false;
      if (node.parent_id === null) return true;
      
      // If parent is collapsed or hidden, this child is hidden
      if (collapsedNodes.has(node.parent_id)) return false;
      return checkVisible(node.parent_id);
    };

    nodes.forEach(n => {
      map.set(n.id, checkVisible(n.id));
    });
    
    return map;
  }, [nodes, collapsedNodes, focusMode, selectedNode, parentToChildren]);

  // Map nodes and edges to React Flow representations
  useEffect(() => {
    if (!activeProject) return;

    // Filter nodes down to visible ones
    const visibleNodes = nodes.filter(n => visibleNodesMap.get(n.id));

    // Calculate layout coordinates
    let positions: { [key: number]: { x: number; y: number } } = {};
    if (treeMode === 'hierarchical' || treeMode === 'cross-linked') {
      positions = computeTreeLayout(nodes, collapsedNodes);
    } else {
      // Dynamic graph mode: Use positions from backend
      nodes.forEach(n => {
        positions[n.id] = { x: n.position_x, y: n.position_y };
      });
    }

    // React Flow Nodes
    const flowNodes: RFNode[] = visibleNodes.map(node => {
      const hasChildren = (parentToChildren.get(node.id) || []).length > 0;
      const isSearchMatch = 
        searchQuery && 
        (node.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
         node.markdown_content.toLowerCase().includes(searchQuery.toLowerCase()) ||
         node.tags.some(t => t.toLowerCase().includes(searchQuery.toLowerCase())));

      const isTypeFiltered = filterNodeTypeId && node.node_type?.id !== filterNodeTypeId;
      const isTagFiltered = filterTag && !node.tags.includes(filterTag);
      
      // Subtle gray-out for unmatched search terms or filters
      const isHighlighted = searchQuery ? isSearchMatch : true;
      const isFilteredOut = isTypeFiltered || isTagFiltered;

      return {
        id: node.id.toString(),
        type: 'custom',
        position: positions[node.id] || { x: node.position_x, y: node.position_y },
        data: {
          node,
          hasChildren
        },
        style: {
          opacity: isFilteredOut ? 0.2 : (isHighlighted ? 1 : 0.45)
        }
      };
    });

    // React Flow Edges
    const flowEdges: Edge[] = [];

    // 1. Parent-child edges (Solid Bezier)
    visibleNodes.forEach(node => {
      if (node.parent_id !== null && visibleNodesMap.get(node.parent_id)) {
        flowEdges.push({
          id: `pc-${node.parent_id}-${node.id}`,
          source: node.parent_id.toString(),
          target: node.id.toString(),
          type: 'default',
          animated: false,
          style: { stroke: '#475569', strokeWidth: 2 }
        });
      }
    });

    // 2. Custom cross-links (Dashed color-accented edges, only in cross-linked and dynamic modes)
    if (treeMode === 'cross-linked' || treeMode === 'dynamic') {
      relationships.forEach(rel => {
        if (visibleNodesMap.get(rel.source_node_id) && visibleNodesMap.get(rel.target_node_id)) {
          flowEdges.push({
            id: `rel-${rel.id}`,
            source: rel.source_node_id.toString(),
            target: rel.target_node_id.toString(),
            type: 'simplebezier',
            animated: true,
            label: rel.label,
            labelStyle: { fill: '#94a3b8', fontSize: 10, fontWeight: 500 },
            labelBgPadding: [4, 2],
            labelBgBorderRadius: 4,
            labelBgStyle: { fill: '#1e293b', fillOpacity: 0.9, stroke: '#334155' },
            style: { stroke: '#10b981', strokeWidth: 2, strokeDasharray: '5,5' },
            markerEnd: {
              type: MarkerType.ArrowClosed,
              color: '#10b981',
              width: 14,
              height: 14
            }
          });
        }
      });
    }

    setRfNodes(flowNodes);
    setRfEdges(flowEdges);
  }, [nodes, relationships, activeProject, treeMode, collapsedNodes, visibleNodesMap, parentToChildren, searchQuery, filterNodeTypeId, filterTag]);

  // Center canvas on project loading
  useEffect(() => {
    if (nodes.length > 0 && reactFlowInstance) {
      setTimeout(() => {
        reactFlowInstance.fitView({ padding: 0.2, duration: 800 });
      }, 100);
    }
  }, [activeProject?.id, treeMode]);

  // Handle Dragging in Dynamic Mode
  const onNodeDragStop = async (_event: React.MouseEvent, node: RFNode) => {
    if (treeMode !== 'dynamic') return;
    const nodeId = parseInt(node.id);
    try {
      await updateNode(nodeId, {
        position_x: node.position.x,
        position_y: node.position.y
      });
    } catch (err) {
      console.error('Failed to update dragged node position');
    }
  };

  // Jump to specific node coordinate
  const jumpToNode = (nodeId: number) => {
    const node = rfNodes.find(n => n.id === nodeId.toString());
    if (node && reactFlowInstance) {
      reactFlowInstance.setCenter(node.position.x + 100, node.position.y + 40, {
        zoom: 1.4,
        duration: 800
      });
      const originalNode = nodes.find(n => n.id === nodeId);
      if (originalNode) {
        setSelectedNode(originalNode);
      }
    }
  };

  // Create isolated Root node in single root project if none exists
  const handleCreateRoot = () => {
    if (!activeProject) return;
    createNode(activeProject.id, 'Root Architecture Node', 1, null, 400, 100);
  };

  if (!activeProject) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-[#0b0f19] text-slate-500">
        <HelpCircle size={48} className="mb-4 text-slate-700 animate-pulse" />
        <h2 className="text-lg font-bold text-slate-400">No Project Selected</h2>
        <p className="text-sm mt-1">Select an existing project or create a new one to begin.</p>
      </div>
    );
  }

  // Handle keyboard ESC to cancel connection mode
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && connectingSourceNodeId) {
      setConnectingSourceNodeId(null);
    }
  };

  return (
    <div 
      className="flex-1 h-full flex flex-col relative"
      onKeyDown={handleKeyDown}
      tabIndex={0}
    >
      {/* Workspace Header Toolbar */}
      <div className="h-14 border-b border-[#1e293b] bg-[#0c1220]/80 backdrop-blur-xs flex items-center justify-between px-4 z-10 text-slate-200">
        <div className="flex items-center gap-4">
          <div>
            <h2 className="text-sm font-bold text-white leading-tight">{activeProject.name}</h2>
            <p className="text-[10px] text-slate-500 max-w-xs truncate">{activeProject.description || 'No description'}</p>
          </div>
          
          <div className="h-6 w-px bg-[#1e293b]" />
          
          {/* Mode Selector */}
          <div className="flex items-center gap-1 bg-[#121926] p-0.5 rounded-lg border border-[#1e293b]">
            <button
              onClick={() => setTreeMode('hierarchical')}
              className={`px-2 py-1 rounded text-xs font-semibold transition-all ${
                treeMode === 'hierarchical'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Hierarchy
            </button>
            <button
              onClick={() => setTreeMode('cross-linked')}
              className={`px-2 py-1 rounded text-xs font-semibold transition-all ${
                treeMode === 'cross-linked'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Cross-linked
            </button>
            <button
              onClick={() => setTreeMode('dynamic')}
              className={`px-2 py-1 rounded text-xs font-semibold transition-all ${
                treeMode === 'dynamic'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Dynamic
            </button>
          </div>
        </div>

        {/* Right toolbar utilities */}
        <div className="flex items-center gap-3">
          {/* Search Toggle */}
          <div className="relative">
            <button
              onClick={() => setSearchOpen(!searchOpen)}
              className={`p-2 rounded-lg border transition-all ${
                searchOpen || searchQuery
                  ? 'border-blue-500/50 bg-blue-500/10 text-blue-400'
                  : 'border-[#1e293b] hover:border-[#334155] text-slate-400'
              }`}
              title="Search Nodes"
            >
              <Search size={14} />
            </button>

            {searchOpen && (
              <div className="absolute right-0 top-10 w-72 bg-[#0f172a] border border-[#1e293b] rounded-xl shadow-2xl p-3 z-50">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Search Node Registry</span>
                  <button onClick={() => setSearchOpen(false)} className="text-slate-500 hover:text-slate-300">
                    <X size={14} />
                  </button>
                </div>
                <input
                  type="text"
                  placeholder="Type to filter titles, content..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-[#121926] border border-[#1e293b] rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500 placeholder:text-slate-600"
                />

                {/* Node Jump List */}
                {searchQuery && (
                  <div className="mt-2 max-h-40 overflow-y-auto border-t border-[#1e293b] pt-2 space-y-1">
                    {nodes
                      .filter(n => n.title.toLowerCase().includes(searchQuery.toLowerCase()))
                      .map(n => (
                        <button
                          key={n.id}
                          onClick={() => {
                            jumpToNode(n.id);
                            setSearchOpen(false);
                          }}
                          className="w-full text-left px-2 py-1 text-[11px] hover:bg-[#1e293b] rounded text-slate-300 truncate font-mono"
                        >
                          {n.title}
                        </button>
                      ))}
                    {nodes.filter(n => n.title.toLowerCase().includes(searchQuery.toLowerCase())).length === 0 && (
                      <div className="text-[10px] text-slate-600 text-center py-2">No matching nodes</div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Tag Filter Dropdown */}
          {allTags.length > 0 && (
            <div className="flex items-center gap-1.5 bg-[#121926] border border-[#1e293b] rounded-lg px-2.5 py-1 text-xs">
              <Tag size={12} className="text-slate-500" />
              <select
                value={filterTag || ''}
                onChange={(e) => setFilterTag(e.target.value || null)}
                className="bg-transparent border-none text-slate-300 focus:outline-none text-xs"
              >
                <option value="">All Tags</option>
                {allTags.map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          )}

          {/* Node Type Filter */}
          <div className="flex items-center gap-1.5 bg-[#121926] border border-[#1e293b] rounded-lg px-2.5 py-1 text-xs">
            <Filter size={12} className="text-slate-500" />
            <select
              value={filterNodeTypeId || ''}
              onChange={(e) => setFilterNodeTypeId(e.target.value ? parseInt(e.target.value) : null)}
              className="bg-transparent border-none text-slate-300 focus:outline-none text-xs"
            >
              <option value="">All Types</option>
              {nodeTypes.map(nt => (
                <option key={nt.id} value={nt.id}>{nt.name}</option>
              ))}
            </select>
          </div>

          {/* Focus Mode Toggle */}
          {selectedNode && (
            <button
              onClick={() => setFocusMode(!focusMode)}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-semibold transition-all ${
                focusMode
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400'
                  : 'border-[#1e293b] hover:border-[#334155] text-slate-400'
              }`}
              title="Isolate branch focusing only on selected node"
            >
              {focusMode ? <EyeOff size={12} /> : <Eye size={12} />}
              Focus Branch
            </button>
          )}
        </div>
      </div>

      {/* Floating Connection Mode Banner */}
      {connectingSourceNodeId && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 bg-emerald-950 border border-emerald-500/40 rounded-full px-4 py-1.5 flex items-center gap-3 text-xs text-emerald-300 shadow-xl">
          <span>Connection Mode: Select a node to link</span>
          <button 
            onClick={() => setConnectingSourceNodeId(null)}
            className="hover:text-white border-l border-emerald-500/20 pl-2 font-bold"
          >
            Cancel (ESC)
          </button>
        </div>
      )}

      {/* Empty State Action */}
      {nodes.length === 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0b0f19] text-slate-500 z-1">
          <Maximize2 size={36} className="mb-3 text-slate-800" />
          <h3 className="font-bold text-slate-400">Empty Canvas</h3>
          <p className="text-xs mt-1">This project has no root elements.</p>
          <button
            onClick={handleCreateRoot}
            className="mt-4 flex items-center gap-1 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold shadow"
          >
            <Plus size={14} />
            Generate Root Node
          </button>
        </div>
      )}

      {/* React Flow Editor View */}
      <div className="flex-1 w-full h-full">
        <ReactFlow
          nodes={rfNodes}
          edges={rfEdges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          nodeTypes={nodeTypesMap}
          onNodeDragStop={onNodeDragStop}
          onConnect={(connection) => {
            // Standard target-source connection triggers
            if (connection.source && connection.target) {
              createRelationship(
                activeProject.id, 
                parseInt(connection.source), 
                parseInt(connection.target), 
                'related to'
              );
            }
          }}
          // Right-click connection deletion
          onEdgeContextMenu={(e, edge) => {
            e.preventDefault();
            if (edge.id.startsWith('rel-') && confirm('Delete this connection?')) {
              const relId = parseInt(edge.id.replace('rel-', ''));
              deleteRelationship(relId);
            }
          }}
          minZoom={0.1}
          maxZoom={3}
          fitView
        >
          <Background color="#1e293b" gap={24} size={1} />
          <Controls className="bg-[#0f172a] border border-[#1e293b] text-slate-300 rounded" />
          <MiniMap zoomable pannable nodeColor="#475569" />
        </ReactFlow>
      </div>
    </div>
  );
};

export default Canvas;
