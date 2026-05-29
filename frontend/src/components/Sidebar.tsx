import React, { useState, useEffect } from 'react';
import { useTreeStore } from '../store/treeStore';
import { useUIStore } from '../store/uiStore';
import { useAuthStore } from '../store/authStore';
import { Plus, Trash2, Search, Folder, Info, X, LogOut } from 'lucide-react';

export const Sidebar: React.FC = () => {
  const { projects, activeProject, fetchProjects, fetchProjectDetails, createProject, deleteProject, resetTree } = useTreeStore();
  const { resetUI } = useUIStore();
  const { user, logout } = useAuthStore();
  
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [rootMode, setRootMode] = useState<'single' | 'multiple'>('single');
  const [template, setTemplate] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  const handleLogout = () => {
    resetUI();
    resetTree();
    logout();
  };

  const handleSelectProject = (id: number) => {
    resetUI();
    fetchProjectDetails(id);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setIsCreating(true);
    try {
      const proj = await createProject(name, description, rootMode, template || undefined);
      handleSelectProject(proj.id);
      setIsModalOpen(false);
      setName('');
      setDescription('');
      setRootMode('single');
      setTemplate('');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Error creating project');
    } finally {
      setIsCreating(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: number, name: string) => {
    e.stopPropagation();
    if (confirm(`Are you sure you want to delete project "${name}" and all its nodes/files?`)) {
      try {
        await deleteProject(id);
      } catch (err) {
        alert('Failed to delete project');
      }
    }
  };

  const filteredProjects = projects.filter(p =>
    p.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <aside className="w-72 bg-[#090d16] border-r border-[#1e293b] flex flex-col h-full text-slate-300">
      {/* Brand Header */}
      <div className="p-4 border-b border-[#1e293b] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded bg-blue-600 flex items-center justify-center text-white font-bold text-lg shadow-lg shadow-blue-500/20">
            T
          </div>
          <div>
            <h1 className="font-bold text-white text-base leading-tight tracking-wide">ProjectTree OS</h1>
            <span className="text-[10px] text-slate-500 font-mono tracking-widest uppercase">v1.0.0</span>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="p-1.5 rounded-lg text-slate-500 hover:text-red-300 hover:bg-red-950/30 transition-all"
          title="Sign out"
        >
          <LogOut size={16} />
        </button>
      </div>

      {/* Action Area */}
      <div className="p-3">
        <button
          onClick={() => setIsModalOpen(true)}
          className="w-full flex items-center justify-center gap-2 py-2 px-4 bg-blue-600/90 hover:bg-blue-600 transition-all rounded-lg text-white font-medium text-sm shadow-md hover:shadow-blue-600/20"
        >
          <Plus size={16} />
          New Project
        </button>
      </div>

      {/* Search Input */}
      <div className="px-3 pb-3 relative">
        <div className="absolute left-6 top-2 text-slate-500">
          <Search size={16} />
        </div>
        <input
          type="text"
          placeholder="Search projects..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-3 py-1.5 bg-[#121926] border border-[#1e293b] rounded-lg text-slate-200 text-sm focus:outline-none focus:border-blue-500 transition-all placeholder:text-slate-600"
        />
      </div>

      {/* Project List */}
      <div className="flex-1 overflow-y-auto px-2 space-y-1">
        {filteredProjects.length === 0 ? (
          <div className="text-center text-slate-600 text-xs py-8">No projects found</div>
        ) : (
          filteredProjects.map(p => {
            const isActive = activeProject?.id === p.id;
            return (
              <div
                key={p.id}
                onClick={() => handleSelectProject(p.id)}
                className={`group flex items-center justify-between p-2.5 rounded-lg cursor-pointer transition-all ${
                  isActive
                    ? 'bg-blue-500/10 text-blue-400 border border-blue-500/30'
                    : 'hover:bg-[#121926] border border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2.5 overflow-hidden">
                  <Folder size={16} className={isActive ? 'text-blue-400' : 'text-slate-500'} />
                  <span className="truncate text-sm font-medium">{p.name}</span>
                </div>
                <button
                  onClick={(e) => handleDelete(e, p.id, p.name)}
                  className="opacity-0 group-hover:opacity-100 hover:text-red-400 p-1 transition-all rounded"
                  title="Delete Project"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Footer / System Status */}
      <div className="p-3 border-t border-[#1e293b] bg-[#070a11] text-[11px] text-slate-600 font-mono flex items-center justify-between">
        <span className="truncate max-w-[150px]">{user?.username}</span>
        <span className="flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></span>
          Supabase
        </span>
      </div>

      {/* Modal Dialog */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs">
          <div className="bg-[#0f172a] border border-[#1e293b] rounded-xl w-full max-w-md p-6 relative shadow-2xl">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute right-4 top-4 text-slate-400 hover:text-slate-200"
            >
              <X size={18} />
            </button>
            <h2 className="text-lg font-bold text-white mb-4">Create Project</h2>
            
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Project Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Brain Simulator"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#121926] border border-[#1e293b] rounded-lg px-3 py-2 text-slate-200 text-sm focus:outline-none focus:border-blue-500 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Description (Optional)
                </label>
                <textarea
                  placeholder="Summarize the project..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-[#121926] border border-[#1e293b] rounded-lg px-3 py-2 text-slate-200 text-sm focus:outline-none focus:border-blue-500 transition-all h-20 resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Root Tree Configuration
                </label>
                <div className="grid grid-cols-2 gap-3 mt-1">
                  <button
                    type="button"
                    onClick={() => setRootMode('single')}
                    className={`py-2 px-3 rounded-lg text-xs font-medium border transition-all ${
                      rootMode === 'single'
                        ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                        : 'border-[#1e293b] bg-[#121926] text-slate-400'
                    }`}
                  >
                    Single Root Tree
                  </button>
                  <button
                    type="button"
                    onClick={() => setRootMode('multiple')}
                    className={`py-2 px-3 rounded-lg text-xs font-medium border transition-all ${
                      rootMode === 'multiple'
                        ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                        : 'border-[#1e293b] bg-[#121926] text-slate-400'
                    }`}
                  >
                    Multiple Root Trees
                  </button>
                </div>
                <p className="text-[10px] text-slate-500 mt-1 flex items-start gap-1">
                  <Info size={12} className="inline mt-0.5 shrink-0" />
                  {rootMode === 'single' 
                    ? 'Allows exactly one root node. All other nodes must branch from it.' 
                    : 'Allows multiple independent root trees on the same canvas.'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Starter Template (Optional)
                </label>
                <select
                  value={template}
                  onChange={(e) => setTemplate(e.target.value)}
                  className="w-full bg-[#121926] border border-[#1e293b] rounded-lg px-3 py-2 text-slate-200 text-sm focus:outline-none focus:border-blue-500 transition-all"
                >
                  <option value="">Blank Project (No template)</option>
                  <option value="AI Project">AI Project</option>
                  <option value="Startup Planning">Startup Planning</option>
                  <option value="Research System">Research System</option>
                  <option value="Software Architecture">Software Architecture</option>
                  <option value="Personal Knowledge Tree">Personal Knowledge Tree</option>
                </select>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-[#1e293b] rounded-lg text-xs font-medium text-slate-400 hover:bg-[#121926]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-xs font-medium text-white shadow-md disabled:opacity-50"
                >
                  {isCreating ? 'Creating...' : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </aside>
  );
};

export default Sidebar;
