import React, { useState, useRef, useEffect } from 'react';
import { Handle, Position } from '@xyflow/react';
import type { NodeData } from '../types';
import { useUIStore } from '../store/uiStore';
import { useTreeStore } from '../store/treeStore';
import { NodeTypeIcon } from './NodeTypeIcon';
import { ChevronDown, ChevronRight, File, Paperclip, MoreVertical, Copy, Link, Plus, Trash2, Edit } from 'lucide-react';

interface CustomNodeProps {
  id: string;
  selected?: boolean;
  data: {
    node: NodeData;
    hasChildren: boolean;
  };
}

export const CustomNode: React.FC<CustomNodeProps> = ({ selected, data }) => {
  const { node, hasChildren } = data;
  const { toggleNodeCollapse, isNodeCollapsed, setSelectedNode, connectingSourceNodeId, setConnectingSourceNodeId } = useUIStore();
  const { updateNode, createNode, deleteNode, duplicateNode, createRelationship } = useTreeStore();

  const isCollapsed = isNodeCollapsed(node.id);
  const color = node.node_type?.color_accent || '#3b82f6';
  const isConnectionTarget = connectingSourceNodeId !== null && connectingSourceNodeId !== node.id;

  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState(node.title);
  const [showMenu, setShowMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTitle(node.title);
  }, [node.title]);

  // Click outside listener for contextual menu
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowMenu(false);
      }
    };
    if (showMenu) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showMenu]);

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsEditing(true);
  };

  const handleTitleSubmit = async () => {
    setIsEditing(false);
    if (title.trim() && title.trim() !== node.title) {
      try {
        await updateNode(node.id, { title: title.trim() });
      } catch (err) {
        setTitle(node.title);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleTitleSubmit();
    } else if (e.key === 'Escape') {
      setIsEditing(false);
      setTitle(node.title);
    }
  };

  const handleNodeClick = () => {
    if (isConnectionTarget) {
      // Complete relationship connection
      if (connectingSourceNodeId !== null) {
        const label = prompt('Enter connection label (e.g. depends on, related to, blocked by, reference):', 'related to');
        if (label !== null) {
          createRelationship(node.project_id, connectingSourceNodeId, node.id, label.trim() || 'related to');
        }
        setConnectingSourceNodeId(null);
      }
    } else {
      setSelectedNode(node);
    }
  };

  return (
    <div 
      onClick={handleNodeClick}
      className={`relative w-[210px] bg-[#121926] border rounded-lg px-3 py-2 text-slate-200 text-xs shadow-md transition-all cursor-pointer select-none group ${
        selected ? 'ring-2 ring-blue-500 border-transparent shadow-lg' : 'border-[#1e293b] hover:border-slate-500'
      } ${isConnectionTarget ? 'ring-2 ring-emerald-500/80 animate-pulse border-transparent' : ''}`}
      style={{
        borderTop: `3px solid ${color}`
      }}
    >
      {/* Target connection point */}
      <Handle type="target" position={Position.Top} className="opacity-0 group-hover:opacity-100 transition-opacity" />
      
      {/* Node Content */}
      <div className="flex flex-col gap-1">
        {/* Top type label & action menu */}
        <div className="flex items-center justify-between text-[9px] font-semibold uppercase tracking-wider text-slate-500">
          <div className="flex items-center gap-1">
            <NodeTypeIcon name={node.node_type?.icon || 'FileText'} size={10} style={{ color }} />
            <span style={{ color }}>{node.node_type?.name}</span>
          </div>
          <button 
            onClick={(e) => {
              e.stopPropagation();
              setShowMenu(!showMenu);
            }}
            className="hover:text-slate-200 p-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <MoreVertical size={12} />
          </button>
        </div>

        {/* Node Title */}
        <div className="font-semibold text-slate-100 min-h-[16px] truncate leading-snug py-0.5">
          {isEditing ? (
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={handleTitleSubmit}
              onKeyDown={handleKeyDown}
              autoFocus
              onClick={(e) => e.stopPropagation()}
              className="w-full bg-[#1e293b] border border-blue-500 rounded px-1 text-xs text-white focus:outline-none"
            />
          ) : (
            <span onDoubleClick={handleDoubleClick} title="Double click to edit title">
              {node.title}
            </span>
          )}
        </div>

        {/* Metrics/Attachments Bar */}
        <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-500 font-mono">
          {node.attachments?.length > 0 && (
            <span className="flex items-center gap-0.5">
              <Paperclip size={10} />
              {node.attachments.length}
            </span>
          )}
          {node.markdown_content && (
            <span className="flex items-center gap-0.5" title="Has documentation">
              <File size={10} />
              Doc
            </span>
          )}
        </div>
      </div>

      {/* Expand/Collapse branch trigger */}
      {hasChildren && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            toggleNodeCollapse(node.id);
          }}
          className="absolute -bottom-3.5 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-[#1e293b] hover:bg-[#334155] border border-[#334155] flex items-center justify-center text-slate-400 hover:text-slate-100 shadow-md transition-all z-10"
        >
          {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
        </button>
      )}

      {/* Contextual Actions Menu */}
      {showMenu && (
        <div 
          ref={menuRef}
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 top-7 z-20 w-44 bg-[#0f172a] border border-[#1e293b] rounded-lg shadow-xl py-1 text-slate-300 font-medium"
        >
          <button
            onClick={() => {
              setShowMenu(false);
              createNode(node.project_id, 'Child Node', node.node_type?.id || 1, node.id, node.position_x, node.position_y + 150);
            }}
            className="w-full text-left px-3 py-1.5 hover:bg-[#1e293b] hover:text-white flex items-center gap-2 text-xs"
          >
            <Plus size={12} />
            Create Child Node
          </button>
          
          <button
            onClick={() => {
              setShowMenu(false);
              setIsEditing(true);
            }}
            className="w-full text-left px-3 py-1.5 hover:bg-[#1e293b] hover:text-white flex items-center gap-2 text-xs"
          >
            <Edit size={12} />
            Rename Node
          </button>

          <button
            onClick={() => {
              setShowMenu(false);
              setConnectingSourceNodeId(node.id);
            }}
            className="w-full text-left px-3 py-1.5 hover:bg-[#1e293b] hover:text-emerald-400 flex items-center gap-2 text-xs"
          >
            <Link size={12} />
            Connect Unrelated Node
          </button>

          <button
            onClick={async () => {
              setShowMenu(false);
              try {
                const duped = await duplicateNode(node.id);
                setSelectedNode(duped);
              } catch (err) {
                alert('Failed to duplicate node');
              }
            }}
            className="w-full text-left px-3 py-1.5 hover:bg-[#1e293b] hover:text-white flex items-center gap-2 text-xs"
          >
            <Copy size={12} />
            Duplicate Node
          </button>

          <div className="border-t border-[#1e293b] my-1" />

          <button
            onClick={async () => {
              setShowMenu(false);
              if (confirm(`Are you sure you want to delete node "${node.title}" and all its children?`)) {
                try {
                  await deleteNode(node.id);
                  setSelectedNode(null);
                } catch (err) {
                  alert('Failed to delete node');
                }
              }
            }}
            className="w-full text-left px-3 py-1.5 hover:bg-red-950 hover:text-red-400 flex items-center gap-2 text-xs text-red-500"
          >
            <Trash2 size={12} />
            Delete Branch
          </button>
        </div>
      )}

      {/* Source connection point */}
      <Handle type="source" position={Position.Bottom} className="opacity-0 group-hover:opacity-100 transition-opacity" />
    </div>
  );
};

export default CustomNode;
