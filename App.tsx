
import React, { useState, useEffect, useRef } from 'react';
import MoleculeCanvas from './components/MoleculeCanvas';
import DrawingCanvas from './components/DrawingCanvas';
import { discoverMolecule, generateEquationChallenge, checkEquation, interpretSketch, interpretShorthand, validateAndAnalyze } from './services/geminiService';
import { Molecule, DiscoveryTask, GameMode, Atom, EditTool, BondType } from './types';

const App: React.FC = () => {
  const [activeMode, setActiveMode] = useState<GameMode>(GameMode.DISCOVERY);
  const [editTool, setEditTool] = useState<EditTool>('SELECT');
  const [task, setTask] = useState<DiscoveryTask>({
    goal: "Find a high-efficiency organic photovoltaic compound for solar cells > 50% efficiency.",
    status: 'idle',
    iterations: 0
  });
  const [discoveryLog, setDiscoveryLog] = useState<Molecule[]>([]);
  const [currentMolecule, setCurrentMolecule] = useState<Molecule | null>(null);
  const [equationChallenge, setEquationChallenge] = useState<{ equation: string; balanced: string } | null>(null);
  const [userEquation, setUserEquation] = useState('');
  const [shorthand, setShorthand] = useState('');
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(false);
  const [isAiProcessing, setIsAiProcessing] = useState(false);

  // Use a Ref to hold the latest task state for the background discovery loop
  const taskRef = useRef(task);
  useEffect(() => {
    taskRef.current = task;
  }, [task]);

  // Robust Discovery Loop Handler
  const runDiscoveryCycle = async () => {
    if (taskRef.current.status !== 'searching') return;
    
    setIsAiProcessing(true);
    try {
      const nextMol = await discoverMolecule(taskRef.current.goal, taskRef.current.bestMolecule);
      
      setTask(prev => {
        const isBetter = !prev.bestMolecule || (nextMol.score || 0) > (prev.bestMolecule.score || 0);
        return {
          ...prev,
          iterations: prev.iterations + 1,
          bestMolecule: isBetter ? nextMol : prev.bestMolecule
        };
      });

      setCurrentMolecule(prev => {
        if (!prev || (nextMol.score || 0) >= (prev.score || 0)) return nextMol;
        return prev;
      });

      setDiscoveryLog(prev => [nextMol, ...prev].slice(0, 30));
    } catch (e) {
      setFeedback("Agent encountered an error. Retrying in next cycle...");
      console.error("Loop Error:", e);
    } finally {
      setIsAiProcessing(false);
    }
  };

  useEffect(() => {
    let timeoutId: any;
    let isMounted = true;

    const loop = async () => {
      if (!isMounted || taskRef.current.status !== 'searching') return;
      await runDiscoveryCycle();
      if (isMounted && taskRef.current.status === 'searching') {
        timeoutId = setTimeout(loop, 8000); // 8 second interval between AI thoughts
      }
    };

    if (task.status === 'searching') {
      loop();
    }

    return () => {
      isMounted = false;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [task.status, task.goal]);

  const handleSynthesizeSketch = async (base64: string) => {
    setLoading(true);
    setIsAiProcessing(true);
    try {
      const mol = await interpretSketch(base64);
      setCurrentMolecule(mol);
      setActiveMode(GameMode.FREE_BUILD);
    } catch (e) {
      setFeedback("Failed to interpret sketch.");
    } finally {
      setLoading(false);
      setIsAiProcessing(false);
    }
  };

  const handleShorthand = async () => {
    if (!shorthand.trim()) return;
    setLoading(true);
    setIsAiProcessing(true);
    try {
      const mol = await interpretShorthand(shorthand);
      setCurrentMolecule(mol);
      setShorthand('');
      setActiveMode(GameMode.FREE_BUILD);
    } catch (e) {
      setFeedback("Notation error.");
    } finally {
      setLoading(false);
      setIsAiProcessing(false);
    }
  };

  const handleManualAnalyze = async () => {
    if (!currentMolecule) return;
    setLoading(true);
    setIsAiProcessing(true);
    try {
      const analyzed = await validateAndAnalyze(currentMolecule, task.goal);
      setCurrentMolecule(analyzed);
      setFeedback(`Analysis: ${analyzed.name} (${analyzed.score}/100)`);
    } catch (e) {
      setFeedback("Simulation error.");
    } finally {
      setLoading(false);
      setIsAiProcessing(false);
    }
  };

  const onEditAtom = (id: string, element: string) => {
    if (!currentMolecule) return;
    setCurrentMolecule({ ...currentMolecule, atoms: currentMolecule.atoms.map(a => a.id === id ? { ...a, element } : a) });
  };

  const onDeleteAtom = (id: string) => {
    if (!currentMolecule) return;
    setCurrentMolecule({
      ...currentMolecule,
      atoms: currentMolecule.atoms.filter(a => a.id !== id),
      bonds: currentMolecule.bonds.filter(b => b.source !== id && b.target !== id)
    });
  };

  const onAddAtom = (element: string, x: number, y: number) => {
    const newAtom: Atom = { id: Date.now().toString(), element, x, y };
    if (!currentMolecule) {
      setCurrentMolecule({ name: "Custom Project", formula: element, atoms: [newAtom], bonds: [] });
    } else {
      setCurrentMolecule({ ...currentMolecule, atoms: [...currentMolecule.atoms, newAtom] });
    }
  };

  const onAddBond = (source: string, target: string, type: BondType) => {
    if (!currentMolecule) return;
    const exists = currentMolecule.bonds.some(b => (b.source === source && b.target === target) || (b.source === target && b.target === source));
    if (exists) return;
    setCurrentMolecule({ ...currentMolecule, bonds: [...currentMolecule.bonds, { source, target, type }] });
  };

  const onDeleteBond = (source: string, target: string) => {
    if (!currentMolecule) return;
    setCurrentMolecule({ ...currentMolecule, bonds: currentMolecule.bonds.filter(b => !((b.source === source && b.target === target) || (b.source === target && b.target === source))) });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#030712] text-gray-100 overflow-hidden font-sans selection:bg-emerald-500/30">
      
      {/* Header */}
      <header className="px-8 py-4 flex items-center justify-between border-b border-gray-900 bg-black/40 backdrop-blur-2xl z-50 shrink-0">
        <div className="flex items-center gap-12">
          <div className="group flex items-center gap-3">
             <div className="w-10 h-10 bg-emerald-500 rounded-lg flex items-center justify-center shadow-[0_0_20px_rgba(16,185,129,0.4)]">
                <svg className="w-6 h-6 text-black" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M7 2a1 1 0 00-.707 1.707L14.293 11H3a1 1 0 100 2h11.293l-8 8a1 1 0 001.414 1.414l9-9a1 1 0 000-1.414l-9-9A1 1 0 007 2z" clipRule="evenodd" /></svg>
             </div>
             <div>
                <h1 className="text-xl font-black italic tracking-tighter text-white">ALCHEMY<span className="text-emerald-500">MIND</span></h1>
                <p className="text-[9px] mono text-gray-600 uppercase tracking-widest leading-none">AI Molecular Research</p>
             </div>
          </div>
          
          <nav className="hidden md:flex bg-gray-900/40 p-1 rounded-2xl border border-gray-800">
             {Object.values(GameMode).map(mode => (
               <button
                 key={mode}
                 onClick={() => setActiveMode(mode)}
                 className={`px-5 py-2 rounded-xl text-[10px] font-black uppercase tracking-[0.2em] transition-all duration-300 ${
                   activeMode === mode ? 'bg-white text-black' : 'text-gray-500 hover:text-gray-300'
                 }`}
               >
                 {mode.replace('_', ' ')}
               </button>
             ))}
          </nav>
        </div>

        <div className="flex items-center gap-4">
           {isAiProcessing && (
              <div className="flex items-center gap-2 px-3 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-full">
                 <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
                 <span className="text-[9px] mono text-emerald-400 font-bold uppercase tracking-widest">Processing</span>
              </div>
           )}
           <div className="h-8 w-[1px] bg-gray-800"></div>
           <div className="text-right">
              <p className="text-[9px] mono text-gray-600 uppercase">Status</p>
              <p className={`text-[10px] font-bold ${task.status === 'searching' ? 'text-emerald-500' : 'text-blue-500'}`}>
                {task.status.toUpperCase()}
              </p>
           </div>
        </div>
      </header>

      {/* Main Grid */}
      <main className="flex-1 grid grid-cols-12 gap-6 p-6 h-[calc(100vh-80px)] overflow-hidden">
        
        {/* Left Column: Research Engine */}
        <div className="col-span-3 flex flex-col gap-6 overflow-hidden max-h-full">
          <div className="bg-gray-900/20 rounded-[2.5rem] border border-gray-800 p-8 flex flex-col gap-6 backdrop-blur-md shadow-2xl shrink-0">
            <h2 className="text-[10px] font-black uppercase text-emerald-500 tracking-[0.3em]">Discovery Engine</h2>
            <div className="space-y-3">
               <label className="text-[9px] mono text-gray-500 uppercase tracking-widest">Active Hypothesis</label>
               <textarea
                className="w-full bg-black/40 border border-gray-800 rounded-3xl p-5 text-xs mono text-blue-300 focus:outline-none focus:border-blue-500/50 transition-all h-28 resize-none leading-relaxed shadow-inner"
                value={task.goal}
                onChange={(e) => setTask({ ...task, goal: e.target.value })}
               />
            </div>
            <button
              onClick={() => setTask(prev => ({ ...prev, status: prev.status === 'searching' ? 'idle' : 'searching' }))}
              className={`py-5 rounded-[2rem] font-black text-xs uppercase tracking-widest transition-all duration-500 shadow-xl ${
                task.status === 'searching' 
                ? 'bg-red-500/10 text-red-500 border border-red-500/30' 
                : 'bg-emerald-500 text-black hover:bg-emerald-400'
              }`}
            >
              {task.status === 'searching' ? 'Terminate Discovery' : 'Initiate Discovery Loop'}
            </button>
          </div>

          {/* Simulation Archive with scrolling fixed */}
          <div className="flex-1 min-h-0 bg-gray-900/10 rounded-[2.5rem] border border-gray-800 flex flex-col backdrop-blur-sm overflow-hidden">
            <div className="p-6 border-b border-gray-800 flex justify-between items-center bg-black/20 shrink-0">
               <h2 className="text-[10px] font-black uppercase text-gray-500 tracking-widest">Simulation Archive</h2>
               <div className="text-[9px] mono text-emerald-500">{task.iterations} ITERATIONS</div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
              {discoveryLog.length === 0 && (
                <div className="h-full flex items-center justify-center p-12 text-center opacity-20">
                  <p className="text-[10px] mono text-gray-500 uppercase tracking-widest">Awaiting Simulation Results...</p>
                </div>
              )}
              {discoveryLog.map((mol, i) => (
                <div 
                  key={i} 
                  onClick={() => { setCurrentMolecule(mol); setActiveMode(GameMode.DISCOVERY); }}
                  className={`group p-4 rounded-[1.5rem] border transition-all cursor-pointer relative overflow-hidden ${
                    mol.score && task.bestMolecule?.score === mol.score 
                    ? 'bg-emerald-500/10 border-emerald-500/40 shadow-[0_0_15px_rgba(16,185,129,0.1)]' 
                    : 'bg-black/20 border-gray-800 hover:border-gray-700'
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-xs ${
                      (mol.score || 0) > 85 ? 'bg-emerald-500 text-black' : 'bg-gray-800 text-gray-400'
                    }`}>
                      {mol.score || '??'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-[10px] font-bold text-white truncate uppercase tracking-widest">{mol.name}</h4>
                      <p className="text-[9px] text-gray-600 mono truncate">{mol.formula}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Center Column: Workspace */}
        <div className="col-span-6 flex flex-col gap-6 h-full">
          <div className="flex gap-4 items-center shrink-0">
             <div className="flex-1 bg-gray-900/30 rounded-[2.5rem] border border-gray-800 p-2 flex gap-2 shadow-2xl backdrop-blur-md">
                <input 
                  className="flex-1 bg-transparent border-none outline-none px-6 py-2 text-emerald-400 mono font-bold placeholder:text-gray-800 text-sm"
                  placeholder="Express Synth: e.g. Propionic Acid, TNT, Glucose..."
                  value={shorthand}
                  onChange={(e) => setShorthand(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleShorthand()}
                />
                <button 
                 onClick={handleShorthand}
                 className="px-8 bg-emerald-500 text-black rounded-3xl text-[10px] font-black uppercase tracking-widest transition-all hover:bg-emerald-400"
                >
                  Render
                </button>
             </div>
             
             {activeMode === GameMode.FREE_BUILD && (
                <div className="flex bg-gray-900/80 p-2 rounded-[2rem] border border-gray-800 shadow-xl shrink-0">
                   {(['SELECT', 'ATOM', 'BOND', 'ERASE'] as EditTool[]).map(tool => (
                     <button
                        key={tool}
                        onClick={() => setEditTool(tool)}
                        className={`w-10 h-10 rounded-xl transition-all flex items-center justify-center ${
                          editTool === tool ? 'bg-white text-black' : 'text-gray-500 hover:text-white'
                        }`}
                        title={tool}
                     >
                        <span className="text-[10px] font-black">{tool[0]}</span>
                     </button>
                   ))}
                </div>
             )}
          </div>

          <div className="flex-1 min-h-0 relative">
             {activeMode === GameMode.SKETCH ? (
               <DrawingCanvas onSynthesize={handleSynthesizeSketch} isLoading={loading} />
             ) : activeMode === GameMode.EQUATION_BALANCE ? (
               <div className="w-full h-full bg-gray-900/5 rounded-[3rem] border border-gray-800 flex flex-col items-center justify-center p-16 relative overflow-hidden backdrop-blur-sm">
                  <div className="max-w-xl w-full text-center space-y-8">
                     <h2 className="text-3xl font-black italic tracking-widest uppercase opacity-40">Equilibrium Optimizer</h2>
                     {!equationChallenge ? (
                        <button 
                          onClick={async () => { setLoading(true); setEquationChallenge(await generateEquationChallenge()); setLoading(false); }}
                          className="w-full py-12 bg-blue-600 text-white text-3xl font-black rounded-[3rem] shadow-2xl hover:bg-blue-500 transition-all active:scale-95"
                        >
                          {loading ? 'Deriving Equation...' : 'Generate Challenge'}
                        </button>
                     ) : (
                        <div className="space-y-8 animate-in fade-in">
                           <div className="bg-black/80 p-12 rounded-[4rem] border border-blue-500/20">
                              <p className="text-3xl font-black mono text-white tracking-widest leading-relaxed">
                                 {equationChallenge.equation}
                              </p>
                           </div>
                           <input 
                             className="w-full bg-black/60 border-2 border-gray-800 rounded-[2.5rem] p-8 text-center text-3xl mono text-blue-400 focus:border-blue-500 outline-none"
                             placeholder="Balance me..."
                             value={userEquation}
                             onChange={(e) => setUserEquation(e.target.value)}
                           />
                           <div className="flex gap-4">
                              <button 
                                onClick={async () => {
                                  setLoading(true);
                                  const res = await checkEquation(equationChallenge.equation, userEquation);
                                  setFeedback(res.correct ? "✅ Equilibrium Optimized" : `❌ Stoichiometry Error: ${res.feedback}`);
                                  setLoading(false);
                                }}
                                className="flex-1 py-6 bg-white text-black font-black uppercase rounded-[2rem] hover:bg-gray-200"
                              >
                                Verify Balancing
                              </button>
                              <button onClick={() => { setEquationChallenge(null); setFeedback(''); }} className="px-10 py-6 bg-gray-900 rounded-[2rem] text-gray-500 font-black text-xs uppercase">Abort</button>
                           </div>
                        </div>
                     )}
                  </div>
               </div>
             ) : (
               <MoleculeCanvas 
                 molecule={currentMolecule} 
                 activeTool={editTool}
                 onEditAtom={onEditAtom}
                 onDeleteAtom={onDeleteAtom}
                 onAddAtom={onAddAtom}
                 onAddBond={onAddBond}
                 onDeleteBond={onDeleteBond}
               />
             )}

             {feedback && (
                <div className="absolute bottom-10 left-10 right-10 z-50 p-6 bg-black/95 border border-emerald-500/20 rounded-[2.5rem] shadow-2xl flex justify-between items-center animate-in slide-in-from-bottom-12 backdrop-blur-xl">
                   <div className="flex items-center gap-4">
                      <div className={`w-3 h-3 rounded-full ${feedback.includes('✅') ? 'bg-emerald-500' : 'bg-red-500'} shadow-[0_0_15px_currentColor]`}></div>
                      <p className="text-sm font-bold text-gray-200">{feedback}</p>
                   </div>
                   <button onClick={() => setFeedback('')} className="text-[10px] font-black uppercase text-gray-600 hover:text-white">Close</button>
                </div>
             )}
          </div>
        </div>

        {/* Right Column: Spectroscopy */}
        <div className="col-span-3 flex flex-col gap-6 overflow-hidden max-h-full">
           <div className="flex-1 min-h-0 bg-gray-900/20 rounded-[2.5rem] border border-gray-800 p-8 flex flex-col backdrop-blur-md shadow-2xl overflow-hidden">
              <div className="flex justify-between items-center shrink-0 mb-8">
                 <h2 className="text-[10px] font-black uppercase text-gray-500 tracking-[0.3em]">Analytical Core</h2>
                 {currentMolecule && (
                   <button 
                    onClick={handleManualAnalyze}
                    className="p-3 bg-blue-500 text-black rounded-2xl hover:bg-blue-400 shadow-lg active:scale-95"
                   >
                     <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" /></svg>
                   </button>
                 )}
              </div>
              
              {currentMolecule ? (
                <div className="flex-1 flex flex-col gap-6 overflow-y-auto custom-scrollbar pr-2">
                   <div className="space-y-4">
                      <p className="text-[9px] mono text-gray-600 uppercase tracking-widest">Molecular Profile</p>
                      <div className="bg-black/60 p-6 rounded-[2rem] border border-gray-800 leading-relaxed text-sm text-gray-400 italic">
                         "{currentMolecule.description || 'Raw simulated topological matrix awaiting analytical derivation.'}"
                      </div>
                   </div>

                   <div className="space-y-4">
                      <p className="text-[9px] mono text-gray-600 uppercase tracking-widest">Predicted Metrics</p>
                      <div className="space-y-2">
                        {currentMolecule.properties?.map((prop, i) => (
                          <div key={i} className="flex justify-between items-center bg-black/40 p-5 rounded-2xl border border-gray-800/50">
                             <div className="space-y-1">
                                <span className="text-[9px] font-black text-gray-500 uppercase">{prop.name}</span>
                                <div className="w-16 h-1 bg-gray-800 rounded-full overflow-hidden">
                                   <div className="h-full bg-blue-500" style={{ width: `${(prop.reliability || 0.8) * 100}%` }}></div>
                                </div>
                             </div>
                             <div className="text-right">
                                <span className="text-sm font-black text-blue-400 mono">{prop.value}</span>
                                <span className="text-[9px] mono text-gray-700 ml-1">{prop.unit}</span>
                             </div>
                          </div>
                        ))}
                      </div>
                   </div>

                   <div className="mt-auto space-y-4 shrink-0">
                      <div className="grid grid-cols-2 gap-4">
                         <div className="bg-black/80 p-5 rounded-3xl border border-gray-800 text-center">
                            <p className="text-[9px] mono text-gray-600 mb-1 uppercase tracking-tighter">Stability</p>
                            <p className="text-[11px] font-black text-white uppercase tracking-widest">{currentMolecule.stability || '??'}</p>
                         </div>
                         <div className="bg-black/80 p-5 rounded-3xl border border-gray-800 text-center">
                            <p className="text-[9px] mono text-gray-600 mb-1 uppercase tracking-tighter">Mass</p>
                            <p className="text-[11px] font-black text-white mono">{(currentMolecule.atoms.length * 12.01).toFixed(1)}u</p>
                         </div>
                      </div>
                      <button 
                        onClick={() => {
                          const data = JSON.stringify(currentMolecule, null, 2);
                          const blob = new Blob([data], { type: 'application/json' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a'); a.href = url; a.download = `${currentMolecule.name}.json`; a.click();
                        }}
                        className="w-full py-5 bg-gray-900 border border-gray-800 rounded-[2rem] text-[10px] font-black uppercase tracking-widest text-gray-500 hover:text-white transition-all shadow-inner"
                      >
                        Export Molecular Datasheet
                      </button>
                   </div>
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center opacity-10">
                   <div className="w-24 h-24 border-8 border-gray-600 rounded-full flex items-center justify-center text-5xl font-black italic">?</div>
                </div>
              )}
           </div>

           <div className="h-28 bg-gradient-to-br from-blue-500/10 to-emerald-500/10 rounded-[2.5rem] border border-white/5 p-8 flex items-center justify-between shadow-2xl shrink-0 group overflow-hidden relative">
              <div className="relative z-10">
                 <p className="text-[10px] font-black text-white uppercase tracking-[0.2em] mb-1">AI Research Node</p>
                 <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></div>
                    <p className="text-[11px] mono text-emerald-400 font-bold">GEMINI_BRAIN: ONLINE</p>
                 </div>
              </div>
              <div className="flex gap-1 h-10 items-end">
                 {[1,2,3,4,5,6].map(i => <div key={i} className="w-1.5 bg-emerald-500/30 rounded-full animate-bounce" style={{ height: `${Math.random()*30 + 10}px`, animationDelay: `${i*0.1}s` }}></div>)}
              </div>
           </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="px-8 py-3 bg-black/60 border-t border-gray-900 flex justify-between items-center shrink-0">
         <div className="flex gap-8 items-center">
            <span className="flex items-center gap-2.5 text-[9px] mono text-gray-500 font-bold uppercase tracking-widest">
               <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_10px_#10b981]"></span>
               Research Stream: Active
            </span>
            <span className="text-[9px] mono text-gray-600 uppercase tracking-[0.2em]">Lab: Alpha Station 09</span>
         </div>
         <div className="text-[9px] mono text-gray-700 uppercase tracking-[0.5em] font-black">
            Alchemy Mind Core v2.0.5
         </div>
      </footer>
      
      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 3px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #1f2937; border-radius: 10px; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        .animate-in { animation: fadeIn 0.8s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
      `}</style>
    </div>
  );
};

export default App;
