import { useEffect } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { useTreeStore } from './store/treeStore';
import Sidebar from './components/Sidebar';
import Canvas from './components/Canvas';
import DocPanel from './components/DocPanel';
import AuthGate from './components/AuthGate';

function App() {
  const { fetchNodeTypes } = useTreeStore();

  useEffect(() => {
    // Seed and pull node types once on startup
    fetchNodeTypes();
  }, [fetchNodeTypes]);

  return (
    <ReactFlowProvider>
      <AuthGate>
        <div className="flex w-full h-full bg-[#0b0f19] text-slate-100 overflow-hidden font-sans">
          {/* Left Sidebar navigation */}
          <Sidebar />

          {/* Center zoomable React Flow interactive canvas */}
          <main className="flex-1 h-full min-w-0 bg-[#0b0f19]">
            <Canvas />
          </main>

          {/* Right contextual documentation panel */}
          <DocPanel />
        </div>
      </AuthGate>
    </ReactFlowProvider>
  );
}

export default App;
