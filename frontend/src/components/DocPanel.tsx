import React, { useEffect, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { useUIStore } from '../store/uiStore';
import { API_BASE, useTreeStore } from '../store/treeStore';
import { useAuthStore } from '../store/authStore';
import { NodeTypeIcon } from './NodeTypeIcon';
import { 
  X, 
  Bold, 
  Italic, 
  Code, 
  List, 
  ListOrdered, 
  Quote, 
  Heading1, 
  Heading2, 
  Upload, 
  Download, 
  Trash, 
  FileText, 
  Plus, 
  Tag as TagIcon 
} from 'lucide-react';

export const DocPanel: React.FC = () => {
  const { selectedNode, setSelectedNode } = useUIStore();
  const { nodeTypes, nodes, updateNode, uploadAttachment, deleteAttachment } = useTreeStore();
  const { token } = useAuthStore();
  
  const [tagInput, setTagInput] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  // Initialize TipTap
  const editor = useEditor({
    extensions: [StarterKit],
    content: selectedNode?.markdown_content || '',
    editorProps: {
      attributes: {
        class: 'tiptap prose prose-invert focus:outline-none p-3 bg-[#121926] border border-[#1e293b] rounded-lg text-slate-200 text-sm min-h-[300px]'
      }
    },
    onBlur: ({ editor }) => {
      if (selectedNode) {
        updateNode(selectedNode.id, {
          markdown_content: editor.getHTML()
        });
      }
    }
  });

  // Load new content into TipTap when active node changes
  useEffect(() => {
    if (editor && selectedNode) {
      const currentHTML = editor.getHTML();
      if (currentHTML !== selectedNode.markdown_content) {
        editor.commands.setContent(selectedNode.markdown_content || '');
      }
    }
  }, [selectedNode?.id, editor]);

  if (!selectedNode) return null;

  // Handle Tag Addition
  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const tag = tagInput.trim();
    if (!tag) return;
    
    const newTags = [...(selectedNode.tags || [])];
    if (!newTags.includes(tag)) {
      newTags.push(tag);
      const updated = await updateNode(selectedNode.id, { tags: newTags });
      setSelectedNode(updated);
    }
    setTagInput('');
  };

  // Handle Tag Removal
  const handleRemoveTag = async (tag: string) => {
    const newTags = (selectedNode.tags || []).filter(t => t !== tag);
    const updated = await updateNode(selectedNode.id, { tags: newTags });
    setSelectedNode(updated);
  };

  // File Upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    setIsUploading(true);
    try {
      const file = e.target.files[0];
      await uploadAttachment(selectedNode.id, file);
      // Fetch latest node details to update visual details in sidebar
      const updatedNode = nodes.find(n => n.id === selectedNode.id);
      if (updatedNode) setSelectedNode(updatedNode);
    } catch (err) {
      alert('Failed to upload file');
    } finally {
      setIsUploading(false);
      e.target.value = ''; // clear input
    }
  };

  const handleRemoveFile = async (attachmentId: number) => {
    if (confirm('Delete this file attachment?')) {
      try {
        await deleteAttachment(selectedNode.id, attachmentId);
        const updatedNode = nodes.find(n => n.id === selectedNode.id);
        if (updatedNode) setSelectedNode(updatedNode);
      } catch (err) {
        alert('Failed to delete file');
      }
    }
  };

  // Change Node Type
  const handleTypeChange = async (typeId: number) => {
    try {
      const updated = await updateNode(selectedNode.id, { node_type_id: typeId });
      setSelectedNode(updated);
    } catch (err) {
      alert('Failed to change node type');
    }
  };

  // Change Parent Node (Change Hierarchy)
  const handleParentChange = async (parentIdStr: string) => {
    const parentId = parentIdStr === 'none' ? null : parseInt(parentIdStr);
    try {
      const updated = await updateNode(selectedNode.id, { parent_id: parentId });
      setSelectedNode(updated);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to change parent node');
    }
  };

  // File Previews helper
  const isImage = (filename: string) => /\.(jpg|jpeg|png|gif|webp)$/i.test(filename);
  const isVideo = (filename: string) => /\.(mp4|webm|ogg)$/i.test(filename);
  // Filter candidates for parent selection (exclude self and self descendants to avoid hierarchy cycles)
  const getValidParentOptions = () => {
    const descendants = new Set<number>([selectedNode.id]);
    let added = true;
    while (added) {
      added = false;
      nodes.forEach(n => {
        if (n.parent_id && descendants.has(n.parent_id) && !descendants.has(n.id)) {
          descendants.add(n.id);
          added = true;
        }
      });
    }
    return nodes.filter(n => !descendants.has(n.id));
  };

  const parentOptions = getValidParentOptions();
  const accentColor = selectedNode.node_type?.color_accent || '#3b82f6';

  return (
    <div className="w-[420px] bg-[#090d16] border-l border-[#1e293b] flex flex-col h-full text-slate-300">
      {/* Header */}
      <div className="p-4 border-b border-[#1e293b] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <NodeTypeIcon name={selectedNode.node_type?.icon || 'FileText'} size={18} style={{ color: accentColor }} />
          <h2 className="font-bold text-white text-sm truncate max-w-[260px]">{selectedNode.title}</h2>
        </div>
        <button
          onClick={() => setSelectedNode(null)}
          className="text-slate-400 hover:text-slate-200 p-1 rounded"
        >
          <X size={18} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Type & Hierarchy Config Card */}
        <div className="bg-[#121926]/40 border border-[#1e293b] rounded-lg p-3 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Node Type</span>
            <select
              value={selectedNode.node_type?.id || ''}
              onChange={(e) => handleTypeChange(parseInt(e.target.value))}
              className="bg-[#121926] border border-[#1e293b] rounded text-slate-300 text-xs py-1 px-2 focus:outline-none"
            >
              {nodeTypes.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Parent Branch</span>
            <select
              value={selectedNode.parent_id || 'none'}
              onChange={(e) => handleParentChange(e.target.value)}
              className="bg-[#121926] border border-[#1e293b] rounded text-slate-300 text-xs py-1 px-2 focus:outline-none max-w-[220px]"
            >
              <option value="none">None (Root Node)</option>
              {parentOptions.map(n => (
                <option key={n.id} value={n.id}>{n.title}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Tags Editor */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
            <TagIcon size={12} />
            <span>Labels & Tags</span>
          </div>
          
          <div className="flex flex-wrap gap-1.5">
            {selectedNode.tags?.map(t => (
              <span 
                key={t}
                className="bg-[#1e293b] border border-[#334155] rounded-full px-2 py-0.5 text-[10px] font-semibold text-slate-300 flex items-center gap-1"
              >
                {t}
                <button onClick={() => handleRemoveTag(t)} className="hover:text-red-400 font-bold text-[9px]">&#10005;</button>
              </span>
            ))}
            
            <form onSubmit={handleAddTag} className="flex items-center gap-1">
              <input
                type="text"
                placeholder="Add tag..."
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                className="bg-[#121926] border border-[#1e293b] rounded px-2 py-0.5 text-[10px] text-slate-200 focus:outline-none w-16 focus:w-28 transition-all"
              />
              <button type="submit" className="p-0.5 bg-blue-600/35 hover:bg-blue-600 rounded text-slate-300">
                <Plus size={10} />
              </button>
            </form>
          </div>
        </div>

        {/* TipTap Document Area */}
        <div className="space-y-2">
          <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Markdown Documentation</span>
          
          {/* Editor Toolbar */}
          {editor && (
            <div className="tiptap-editor-toolbar flex flex-wrap gap-1 bg-[#0c1220] border border-[#1e293b] p-1.5 rounded-lg mb-1.5">
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleBold().run()}
                className={editor.isActive('bold') ? 'is-active' : ''}
              >
                <Bold size={14} />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleItalic().run()}
                className={editor.isActive('italic') ? 'is-active' : ''}
              >
                <Italic size={14} />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleCode().run()}
                className={editor.isActive('code') ? 'is-active' : ''}
              >
                <Code size={14} />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
                className={editor.isActive('heading', { level: 1 }) ? 'is-active' : ''}
              >
                <Heading1 size={14} />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                className={editor.isActive('heading', { level: 2 }) ? 'is-active' : ''}
              >
                <Heading2 size={14} />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleBulletList().run()}
                className={editor.isActive('bulletList') ? 'is-active' : ''}
              >
                <List size={14} />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
                className={editor.isActive('orderedList') ? 'is-active' : ''}
              >
                <ListOrdered size={14} />
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleBlockquote().run()}
                className={editor.isActive('blockquote') ? 'is-active' : ''}
              >
                <Quote size={14} />
              </button>
            </div>
          )}

          <EditorContent editor={editor} />
        </div>

        {/* File Attachments */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between border-t border-[#1e293b] pt-3">
            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">File Attachments</span>
            <label className="flex items-center gap-1 py-1 px-2.5 bg-blue-600/20 hover:bg-blue-600/40 text-blue-400 hover:text-white rounded border border-blue-500/20 text-xs font-semibold cursor-pointer transition-all">
              <Upload size={12} />
              Upload
              <input
                type="file"
                className="hidden"
                onChange={handleFileUpload}
                disabled={isUploading}
              />
            </label>
          </div>

          {/* List of Attachments */}
          <div className="space-y-2">
            {selectedNode.attachments?.map(file => {
              const downloadUrl = `${API_BASE}/attachments/${file.id}/download${token ? `?token=${encodeURIComponent(token)}` : ''}`;
              return (
                <div 
                  key={file.id}
                  className="bg-[#121926] border border-[#1e293b] rounded-lg p-2 flex flex-col gap-2 relative group"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 overflow-hidden">
                      <FileText size={16} className="text-slate-500" />
                      <div className="overflow-hidden">
                        <p className="text-xs font-medium text-slate-200 truncate max-w-[240px]" title={file.filename}>
                          {file.filename}
                        </p>
                        <p className="text-[9px] text-slate-500">{(file.file_size / 1024).toFixed(1)} KB</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <a
                        href={downloadUrl}
                        download
                        className="p-1 hover:bg-[#1e293b] text-slate-400 hover:text-slate-100 rounded"
                        title="Download file"
                      >
                        <Download size={14} />
                      </a>
                      <button
                        onClick={() => handleRemoveFile(file.id)}
                        className="p-1 hover:bg-red-950 text-slate-400 hover:text-red-400 rounded"
                        title="Delete attachment"
                      >
                        <Trash size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Previews */}
                  {isImage(file.filename) && (
                    <div className="border border-[#1e293b] rounded overflow-hidden mt-1">
                      <img
                        src={downloadUrl}
                        alt={file.filename}
                        className="max-h-36 w-full object-cover"
                      />
                    </div>
                  )}

                  {isVideo(file.filename) && (
                    <div className="border border-[#1e293b] rounded overflow-hidden mt-1">
                      <video
                        src={downloadUrl}
                        controls
                        className="max-h-40 w-full"
                      />
                    </div>
                  )}
                </div>
              );
            })}

            {(!selectedNode.attachments || selectedNode.attachments.length === 0) && (
              <div className="text-center py-6 text-xs text-slate-600 border border-dashed border-[#1e293b] rounded-lg">
                No attachments uploaded.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DocPanel;
