import React, { useEffect, useRef, useState } from 'react';
import { Code2, Copy, Check, Download } from 'lucide-react';

const LANGUAGES = [
  { id: 'javascript', label: 'JavaScript', ext: 'js' },
  { id: 'python', label: 'Python', ext: 'py' },
  { id: 'cpp', label: 'C++', ext: 'cpp' },
  { id: 'java', label: 'Java', ext: 'java' },
  { id: 'sql', label: 'SQL', ext: 'sql' },
  { id: 'notes', label: 'Session Notes', ext: 'txt' }
];

const DEFAULT_CODE = `// Live Collaborative Code & Notes Pad\n// Both mentor and student can edit here in real time.\n\nfunction solveExample(arr) {\n  return arr.filter(Boolean);\n}\n`;

/**
 * Real-time collaborative code & notes scratchpad synced via Socket.io.
 */
const CodePadPanel = ({ socket, bookingId, initialCode, initialLanguage, onStateChange }) => {
  const [code, setCode] = useState(initialCode || DEFAULT_CODE);
  const [language, setLanguage] = useState(initialLanguage || 'javascript');
  const [copied, setCopied] = useState(false);
  const emitTimerRef = useRef(null);
  const languageRef = useRef(language);
  languageRef.current = language;

  useEffect(() => {
    if (typeof initialCode === 'string' && initialCode.length > 0) {
      setCode(initialCode);
    }
  }, [initialCode]);

  useEffect(() => {
    if (initialLanguage) {
      setLanguage(initialLanguage);
    }
  }, [initialLanguage]);

  useEffect(() => {
    return () => {
      if (emitTimerRef.current) clearTimeout(emitTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!socket) return;

    const handleCodeSync = (payload) => {
      if (typeof payload?.code === 'string') {
        setCode(payload.code);
      }
      if (payload?.language) {
        setLanguage(payload.language);
      }
    };

    const handleLangSync = ({ language: nextLang }) => {
      if (nextLang) setLanguage(nextLang);
    };

    socket.on('code-sync', handleCodeSync);
    socket.on('code-language-change', handleLangSync);

    return () => {
      socket.off('code-sync', handleCodeSync);
      socket.off('code-language-change', handleLangSync);
    };
  }, [socket]);

  const handleCodeChange = (e) => {
    const nextCode = e.target.value;
    setCode(nextCode);
    onStateChange?.({ code: nextCode, language: languageRef.current });

    // Debounce high-frequency keystrokes slightly to avoid flooding WebSocket
    if (emitTimerRef.current) clearTimeout(emitTimerRef.current);
    emitTimerRef.current = setTimeout(() => {
      socket?.emit('code-change', { bookingId, code: nextCode, language: languageRef.current });
    }, 80);
  };

  const handleLanguageChange = (e) => {
    const nextLang = e.target.value;
    setLanguage(nextLang);
    onStateChange?.({ code, language: nextLang });
    socket?.emit('code-language-change', { bookingId, language: nextLang });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (err) {
      console.warn('Copy failed:', err);
    }
  };

  const handleDownload = () => {
    const langMeta = LANGUAGES.find(l => l.id === language) || LANGUAGES[0];
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `campusconnect-session-${bookingId}.${langMeta.ext}`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const lineCount = code.split('\n').length;

  return (
    <div className="flex flex-col h-full min-h-[420px] bg-slate-950 rounded-3xl border border-brand-500/30 overflow-hidden shadow-2xl">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-900/90 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <Code2 className="w-4 h-4 text-brand-400" />
          <span className="text-xs font-bold text-white">Live Collaborative Code Pad</span>
          <select
            aria-label="Code pad language"
            value={language}
            onChange={handleLanguageChange}
            className="ml-2 px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-brand-500"
          >
            {LANGUAGES.map(l => (
              <option key={l.id} value={l.id}>{l.label}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="px-2.5 py-1.5 rounded-xl bg-brand-500/20 hover:bg-brand-500/30 text-brand-300 text-xs font-semibold flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* Editor Body with Line Numbers */}
      <div className="flex flex-1 overflow-hidden font-mono text-xs sm:text-sm">
        <div className="py-4 px-3 bg-slate-900/60 border-r border-slate-800/80 text-slate-600 select-none text-right leading-6 overflow-hidden">
          {Array.from({ length: lineCount }, (_, idx) => (
            <div key={idx}>{idx + 1}</div>
          ))}
        </div>
        <textarea
          aria-label="Collaborative code and notes editor"
          value={code}
          onChange={handleCodeChange}
          spellCheck={false}
          className="flex-1 p-4 bg-slate-950 text-slate-100 leading-6 resize-none focus:outline-none overflow-y-auto"
          placeholder="Write code, algorithms, or shared study notes together..."
        />
      </div>
    </div>
  );
};

export default CodePadPanel;
