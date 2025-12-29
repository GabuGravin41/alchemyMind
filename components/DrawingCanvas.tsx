
import React, { useRef, useState, useEffect } from 'react';

interface DrawingCanvasProps {
  onSynthesize: (base64: string) => void;
  isLoading: boolean;
}

const DrawingCanvas: React.FC<DrawingCanvasProps> = ({ onSynthesize, isLoading }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasContent, setHasContent] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set high resolution
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * 2;
    canvas.height = rect.height * 2;
    ctx.scale(2, 2);
    ctx.lineCap = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#fff';

    // Background
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, []);

  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    setIsDrawing(true);
    draw(e);
  };

  const endDrawing = () => {
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.beginPath();
    }
  };

  const draw = (e: any) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX || (e.touches && e.touches[0].clientX)) - rect.left;
    const y = (e.clientY || (e.touches && e.touches[0].clientY)) - rect.top;

    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y);
    setHasContent(true);
  };

  const clear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasContent(false);
  };

  const handleSynthesize = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Get image as base64 (removing the header)
    const dataUrl = canvas.toDataURL('image/png');
    const base64 = dataUrl.split(',')[1];
    onSynthesize(base64);
  };

  return (
    <div className="w-full h-full flex flex-col gap-4 relative">
      <div className="flex-1 rounded-2xl border-4 border-dashed border-gray-800 overflow-hidden relative group">
        <canvas
          ref={canvasRef}
          onMouseDown={startDrawing}
          onMouseUp={endDrawing}
          onMouseMove={draw}
          onTouchStart={startDrawing}
          onTouchEnd={endDrawing}
          onTouchMove={draw}
          className="w-full h-full cursor-crosshair touch-none"
        />
        <div className="absolute top-4 right-4 flex gap-2">
          <button 
            onClick={clear}
            className="px-4 py-2 bg-gray-900/80 text-white rounded-lg text-xs hover:bg-red-900 transition-colors"
          >
            ERASE ALL
          </button>
        </div>
        {isLoading && (
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center gap-4">
             <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
             <p className="text-emerald-400 mono animate-pulse">REASONING OVER SKETCH...</p>
          </div>
        )}
      </div>
      <button
        onClick={handleSynthesize}
        disabled={!hasContent || isLoading}
        className="w-full py-4 bg-emerald-500 text-black font-black text-lg rounded-2xl hover:bg-emerald-400 disabled:opacity-50 disabled:grayscale transition-all shadow-[0_0_20px_rgba(16,185,129,0.3)]"
      >
        {isLoading ? 'ANALYZING ATOMS...' : 'SYNTHESIZE FROM DRAWING'}
      </button>
      <div className="text-[10px] text-gray-500 mono text-center">
        DRAW YOUR MOLECULE FREELY. GEMINI WILL EXTRACT THE TOPOLOGY.
      </div>
    </div>
  );
};

export default DrawingCanvas;
