export interface Project {
  id: number;
  name: string;
  description: string;
  root_mode: 'single' | 'multiple';
  created_at: string;
  updated_at: string;
}

export interface User {
  id: number;
  username: string;
  created_at: string;
}

export interface NodeType {
  id: number;
  name: string;
  icon: string;
  color_accent: string;
  is_custom: boolean;
}

export interface Attachment {
  id: number;
  node_id: number;
  filename: string;
  mime_type: string;
  file_size: number;
  created_at: string;
}

export interface NodeData {
  id: number;
  project_id: number;
  parent_id: number | null;
  title: string;
  node_type: NodeType;
  node_type_id?: number;
  markdown_content: string;
  position_x: number;
  position_y: number;
  is_expanded: boolean;
  tags: string[];
  attachments: Attachment[];
  created_at: string;
  updated_at: string;
}

export interface Relationship {
  id: number;
  project_id: number;
  source_node_id: number;
  target_node_id: number;
  label: string;
}

export interface ProjectDetail {
  project: Project;
  nodes: NodeData[];
  relationships: Relationship[];
}
