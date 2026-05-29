import { create } from 'zustand';
import type { Project, NodeData, Relationship, NodeType, Attachment } from '../types';

export const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

const getAuthHeaders = (): Record<string, string> => {
  const token = localStorage.getItem('project-tree-token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

interface TreeState {
  projects: Project[];
  activeProject: Project | null;
  nodes: NodeData[];
  relationships: Relationship[];
  nodeTypes: NodeType[];
  loading: boolean;
  resetTree: () => void;
  
  fetchProjects: () => Promise<void>;
  fetchProjectDetails: (projectId: number) => Promise<void>;
  fetchNodeTypes: () => Promise<void>;
  
  createProject: (name: string, description: string, rootMode: 'single' | 'multiple', template?: string) => Promise<Project>;
  deleteProject: (projectId: number) => Promise<void>;
  
  createNode: (projectId: number, title: string, nodeTypeId: number, parentId: number | null, x?: number, y?: number) => Promise<NodeData>;
  updateNode: (nodeId: number, data: Partial<NodeData>) => Promise<NodeData>;
  deleteNode: (nodeId: number) => Promise<void>;
  duplicateNode: (nodeId: number) => Promise<NodeData>;
  
  createRelationship: (projectId: number, sourceNodeId: number, targetNodeId: number, label: string) => Promise<Relationship>;
  deleteRelationship: (relationshipId: number) => Promise<void>;
  
  uploadAttachment: (nodeId: number, file: File) => Promise<Attachment>;
  deleteAttachment: (nodeId: number, attachmentId: number) => Promise<void>;
}

export const useTreeStore = create<TreeState>((set) => ({
  projects: [],
  activeProject: null,
  nodes: [],
  relationships: [],
  nodeTypes: [],
  loading: false,

  resetTree: () => set({
    projects: [],
    activeProject: null,
    nodes: [],
    relationships: [],
    loading: false
  }),

  fetchProjects: async () => {
    set({ loading: true });
    try {
      const res = await fetch(`${API_BASE}/projects`, {
        headers: getAuthHeaders()
      });
      if (!res.ok) throw new Error('Failed to fetch projects');
      const data = await res.json();
      set({ projects: data });
    } catch (err) {
      console.error('Error fetching projects:', err);
    } finally {
      set({ loading: false });
    }
  },

  fetchProjectDetails: async (projectId: number) => {
    set({ loading: true });
    try {
      const res = await fetch(`${API_BASE}/projects/${projectId}`, {
        headers: getAuthHeaders()
      });
      if (!res.ok) throw new Error('Failed to load project details');
      const data = await res.json();
      set({
        activeProject: data.project,
        nodes: data.nodes,
        relationships: data.relationships
      });
    } catch (err) {
      console.error('Error fetching project details:', err);
    } finally {
      set({ loading: false });
    }
  },

  fetchNodeTypes: async () => {
    try {
      const res = await fetch(`${API_BASE}/node_types`);
      const data = await res.json();
      set({ nodeTypes: data });
    } catch (err) {
      console.error('Error fetching node types:', err);
    }
  },

  createProject: async (name: string, description: string, rootMode: 'single' | 'multiple', template?: string) => {
    const res = await fetch(`${API_BASE}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ name, description, root_mode: rootMode, template })
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create project');
    }
    const newProject = await res.json();
    set(state => ({ projects: [newProject, ...state.projects] }));
    return newProject;
  },

  deleteProject: async (projectId: number) => {
    const res = await fetch(`${API_BASE}/projects/${projectId}`, {
      method: 'DELETE'
      , headers: getAuthHeaders()
    });
    if (!res.ok) throw new Error('Failed to delete project');
    
    set(state => {
      const filteredProjects = state.projects.filter(p => p.id !== projectId);
      const wasActive = state.activeProject?.id === projectId;
      return {
        projects: filteredProjects,
        activeProject: wasActive ? null : state.activeProject,
        nodes: wasActive ? [] : state.nodes,
        relationships: wasActive ? [] : state.relationships
      };
    });
  },

  createNode: async (projectId: number, title: string, nodeTypeId: number, parentId: number | null, x?: number, y?: number) => {
    const res = await fetch(`${API_BASE}/projects/${projectId}/nodes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ title, node_type_id: nodeTypeId, parent_id: parentId, position_x: x, position_y: y })
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create node');
    }
    const newNode = await res.json();
    set(state => ({ nodes: [...state.nodes, newNode] }));
    return newNode;
  },

  updateNode: async (nodeId: number, data: Partial<NodeData>) => {
    const res = await fetch(`${API_BASE}/nodes/${nodeId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to update node');
    }
    const updatedNode = await res.json();
    set(state => ({
      nodes: state.nodes.map(n => n.id === nodeId ? updatedNode : n)
    }));
    return updatedNode;
  },

  deleteNode: async (nodeId: number) => {
    const res = await fetch(`${API_BASE}/nodes/${nodeId}`, {
      method: 'DELETE'
      , headers: getAuthHeaders()
    });
    if (!res.ok) throw new Error('Failed to delete node');
    
    set(state => {
      // Find all sub-descendants recursively to filter out from frontend state
      const toDelete = new Set<number>([nodeId]);
      let added = true;
      while (added) {
        added = false;
        state.nodes.forEach(n => {
          if (n.parent_id && toDelete.has(n.parent_id) && !toDelete.has(n.id)) {
            toDelete.add(n.id);
            added = true;
          }
        });
      }
      
      return {
        nodes: state.nodes.filter(n => !toDelete.has(n.id)),
        // Filter relationships referencing deleted nodes
        relationships: state.relationships.filter(r => 
          !toDelete.has(r.source_node_id) && !toDelete.has(r.target_node_id)
        )
      };
    });
  },

  duplicateNode: async (nodeId: number) => {
    const res = await fetch(`${API_BASE}/nodes/${nodeId}/duplicate`, {
      method: 'POST'
      , headers: getAuthHeaders()
    });
    if (!res.ok) throw new Error('Failed to duplicate node');
    const newNode = await res.json();
    set(state => ({ nodes: [...state.nodes, newNode] }));
    return newNode;
  },

  createRelationship: async (projectId: number, sourceNodeId: number, targetNodeId: number, label: string) => {
    const res = await fetch(`${API_BASE}/projects/${projectId}/relationships`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ source_node_id: sourceNodeId, target_node_id: targetNodeId, label })
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create connection');
    }
    const newRel = await res.json();
    set(state => ({
      relationships: [
        ...state.relationships.filter(r => !(r.source_node_id === sourceNodeId && r.target_node_id === targetNodeId)),
        newRel
      ]
    }));
    return newRel;
  },

  deleteRelationship: async (relationshipId: number) => {
    const res = await fetch(`${API_BASE}/relationships/${relationshipId}`, {
      method: 'DELETE'
      , headers: getAuthHeaders()
    });
    if (!res.ok) throw new Error('Failed to delete connection');
    set(state => ({
      relationships: state.relationships.filter(r => r.id !== relationshipId)
    }));
  },

  uploadAttachment: async (nodeId: number, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    
    const res = await fetch(`${API_BASE}/nodes/${nodeId}/attachments`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: formData
    });
    if (!res.ok) throw new Error('Failed to upload file');
    const newAttachment = await res.json();
    
    set(state => ({
      nodes: state.nodes.map(n => {
        if (n.id === nodeId) {
          return {
            ...n,
            attachments: [...n.attachments, newAttachment]
          };
        }
        return n;
      })
    }));
    return newAttachment;
  },

  deleteAttachment: async (nodeId: number, attachmentId: number) => {
    const res = await fetch(`${API_BASE}/attachments/${attachmentId}`, {
      method: 'DELETE'
      , headers: getAuthHeaders()
    });
    if (!res.ok) throw new Error('Failed to delete attachment');
    
    set(state => ({
      nodes: state.nodes.map(n => {
        if (n.id === nodeId) {
          return {
            ...n,
            attachments: n.attachments.filter(a => a.id !== attachmentId)
          };
        }
        return n;
      })
    }));
  }
}));
