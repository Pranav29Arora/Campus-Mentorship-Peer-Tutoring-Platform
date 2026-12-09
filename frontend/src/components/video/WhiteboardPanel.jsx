import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Pencil, Eraser, Highlighter, Undo2, Trash2, Download } from 'lucide-react';

const COLORS = ['#ffffff', '#818cf8', '#34d399', '#fbbf24', '#f87171', '#38bdf8'];

/**
 * Real-time collaborative HTML5 Canvas whiteboard synced over Socket.io.
 * Uses normalized [0..1] coordinates so strokes render identically across screen sizes.
 */
const WhiteboardPanel = ({ socket, bookingId, initialStrokes = [], onStrokesChange }) => {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const isDrawingRef = useRef(false);
  const currentStrokeRef = useRef(null);

  const [strokes, setStrokes] = useState(initialStrokes);
  const [tool, setTool] = useState('pen'); // 'pen' | 'highlighter' | 'eraser'
  const [color, setColor] = useState('#818cf8');
  const [lineWidth, setLineWidth] = useState(3);
  const strokesRef = useRef(strokes);
  strokesRef.current = strokes;

  useEffect(() => {
    if (initialStrokes !== strokesRef.current) {
      setStrokes(initialStrokes);
    }
  }, [initialStrokes]);

  const drawStroke = useCallback((ctx, stroke, width, height) => {
    if (!stroke || !stroke.points || stroke.points.length === 0) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (stroke.tool === 'eraser') {
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = (stroke.width || 4) * 4;
      ctx.globalAlpha = 1;
    } else if (stroke.tool === 'highlighter') {
      ctx.strokeStyle = stroke.color || '#fbbf24';
      ctx.lineWidth = (stroke.width || 3) * 4;
      ctx.globalAlpha = 0.35;
    } else {
      ctx.strokeStyle = stroke.color || '#ffffff';
      ctx.lineWidth = stroke.width || 3;
      ctx.globalAlpha = 1;
    }

    ctx.beginPath();
    const first = stroke.points[0];
    ctx.moveTo(first.x * width, first.y * height);

    for (let i = 1; i < stroke.points.length; i++) {
      const pt = stroke.points[i];
      ctx.lineTo(pt.x * width, pt.y * height);
    }
    if (stroke.points.length === 1) {
      ctx.lineTo(first.x * width + 0.01, first.y * height + 0.01);
    }
    ctx.stroke();
    ctx.restore();
  }, []);

  const redrawCanvas = useCallback((strokeList) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle dot grid for academic sketching
    ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
    const step = 28;
    for (let x = step; x < canvas.width; x += step) {
      for (let y = step; y < canvas.height; y += step) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    strokeList.forEach(s => drawStroke(ctx, s, canvas.width, canvas.height));
  }, [drawStroke]);

  // Resize observer keeps canvas crisp and responsive without re-attaching per stroke
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        canvas.width = rect.width;
        canvas.height = rect.height;
        redrawCanvas(strokesRef.current);
      }
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    return () => observer.disconnect();
  }, [redrawCanvas]);

  // Redraw whenever strokes update
  useEffect(() => {
    redrawCanvas(strokes);
    if (strokes !== initialStrokes) {
      onStrokesChange?.(strokes);
    }
  }, [strokes, redrawCanvas, onStrokesChange]);

  // Socket listeners for remote whiteboard edits
  useEffect(() => {
    if (!socket) return;

    const handleRemoteDraw = ({ stroke }) => {
      if (!stroke) return;
      setStrokes(prev => [...prev, stroke]);
    };
    const handleSync = ({ strokes: syncedStrokes }) => {
      if (Array.isArray(syncedStrokes)) {
        setStrokes(syncedStrokes);
      }
    };
    const handleClear = () => {
      setStrokes([]);
    };

    socket.on('whiteboard-draw', handleRemoteDraw);
    socket.on('whiteboard-sync', handleSync);
    socket.on('whiteboard-clear', handleClear);

    return () => {
      socket.off('whiteboard-draw', handleRemoteDraw);
      socket.off('whiteboard-sync', handleSync);
      socket.off('whiteboard-clear', handleClear);
    };
  }, [socket]);

  const getNormalizedPoint = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height))
    };
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    const pt = getNormalizedPoint(e);
    isDrawingRef.current = true;
    currentStrokeRef.current = {
      tool,
      color,
      width: lineWidth,
      points: [pt]
    };
  };

  const handlePointerMove = (e) => {
    if (!isDrawingRef.current || !currentStrokeRef.current) return;
    e.preventDefault();
    const pt = getNormalizedPoint(e);
    currentStrokeRef.current.points.push(pt);

    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      drawStroke(ctx, currentStrokeRef.current, canvas.width, canvas.height);
    }
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current || !currentStrokeRef.current) return;
    isDrawingRef.current = false;
    const completedStroke = currentStrokeRef.current;
    currentStrokeRef.current = null;

    setStrokes(prev => [...prev, completedStroke]);
    socket?.emit('whiteboard-draw', { bookingId, stroke: completedStroke });
  };

  const handleUndo = () => {
    setStrokes(prev => prev.slice(0, -1));
    socket?.emit('whiteboard-undo', { bookingId });
  };

  const handleClear = () => {
    setStrokes([]);
    socket?.emit('whiteboard-clear', { bookingId });
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `campusconnect-whiteboard-${bookingId}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="flex flex-col h-full min-h-[420px] bg-slate-950 rounded-3xl border border-indigo-500/30 overflow-hidden shadow-2xl">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-900/90 border-b border-slate-800">
        <div className="flex items-center gap-1.5">
          {[
            { id: 'pen', icon: Pencil, label: 'Pen' },
            { id: 'highlighter', icon: Highlighter, label: 'Highlight' },
            { id: 'eraser', icon: Eraser, label: 'Eraser' }
          ].map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTool(id)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
                tool === id
                  ? 'bg-indigo-500 text-white shadow'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>

        {/* Colors */}
        <div className="flex items-center gap-1.5">
          {COLORS.map(c => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setColor(c);
                if (tool === 'eraser') setTool('pen');
              }}
              className={`w-5 h-5 rounded-full border-2 transition-transform ${
                color === c && tool !== 'eraser' ? 'border-white scale-125' : 'border-slate-700'
              }`}
              style={{ backgroundColor: c }}
              title={`Color ${c}`}
            />
          ))}
          <select
            value={lineWidth}
            onChange={(e) => setLineWidth(Number(e.target.value))}
            className="ml-2 px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-xs text-slate-200 focus:outline-none"
            title="Stroke size"
          >
            <option value={2}>Thin</option>
            <option value={4}>Medium</option>
            <option value={7}>Thick</option>
          </select>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={strokes.length === 0}
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200"
            title="Undo last stroke"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={strokes.length === 0}
            className="p-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-40 text-rose-400"
            title="Clear board"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 text-xs font-semibold flex items-center gap-1"
            title="Export whiteboard as PNG"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Save PNG</span>
          </button>
        </div>
      </div>

      {/* Canvas Area */}
      <div ref={containerRef} className="relative flex-1 w-full h-full min-h-[360px] touch-none cursor-crosshair">
        <canvas
          ref={canvasRef}
          onMouseDown={handlePointerDown}
          onMouseMove={handlePointerMove}
          onMouseUp={handlePointerUp}
          onMouseLeave={handlePointerUp}
          onTouchStart={handlePointerDown}
          onTouchMove={handlePointerMove}
          onTouchEnd={handlePointerUp}
          className="block w-full h-full"
        />
        <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-slate-900/80 border border-slate-800 text-[10px] text-slate-400 pointer-events-none">
          Live Shared Whiteboard • Synced in real time
        </span>
      </div>
    </div>
  );
};

export default WhiteboardPanel;
