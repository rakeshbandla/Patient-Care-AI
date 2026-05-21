import React, { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Upload, FileText, Activity, AlertCircle, CheckCircle, Image as ImageIcon, Loader2, Clock, ChevronLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const LOADING_MESSAGES = [
  "Reading your prescription carefully...",
  "Identifying the medicines and dosages...",
  "Building a simple schedule for you...",
  "Gathering food and safety precautions...",
  "Almost ready..."
];

interface HistoryItem {
  id: string;
  date: string;
  result: string;
  text: string;
  image: string | null;
}

export default function App() {
  const [text, setText] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMsgIdx, setLoadingMsgIdx] = useState(0);
  
  const [rewriteInstruction, setRewriteInstruction] = useState('');
  const [rewriting, setRewriting] = useState(false);

  const [extractedText, setExtractedText] = useState('');
  const [reviewMode, setReviewMode] = useState(false);

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [viewMode, setViewMode] = useState<'new' | 'history' | 'detail'>('new');
  const [selectedHistory, setSelectedHistory] = useState<HistoryItem | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem('prescriptionHistory');
    if (saved) {
      try {
        setHistory(JSON.parse(saved));
      } catch(e) {}
    }
  }, []);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (loading) {
      interval = setInterval(() => {
        setLoadingMsgIdx((prev) => (prev + 1) % LOADING_MESSAGES.length);
      }, 2500);
    } else {
      setLoadingMsgIdx(0);
    }
    return () => clearInterval(interval);
  }, [loading]);

  const saveToHistory = (itemResult: string) => {
    const newItem: HistoryItem = {
      id: Date.now().toString(),
      date: new Date().toISOString(),
      result: itemResult,
      text,
      image,
    };
    const newHistory = [newItem, ...history];
    setHistory(newHistory);
    localStorage.setItem('prescriptionHistory', JSON.stringify(newHistory));
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please upload a valid image file (JPG, PNG).');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      if (typeof event.target?.result === 'string') {
        setImage(event.target.result);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (typeof event.target?.result === 'string') {
          setImage(event.target.result);
          setError(null);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAnalyze = async () => {
    if (!text.trim() && !image) {
      setError("Please paste your prescription text or upload an image.");
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch('/api/extract-prescription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, image }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Something went wrong while reading.');
      }

      if (data.result.trim() === 'ERROR: NOT_A_PRESCRIPTION') {
        throw new Error('We could not identify a valid prescription from your request. Please upload a clear image of a prescription or provide valid medical details.');
      }

      setExtractedText(data.result);
      setReviewMode(true);
    } catch (err: any) {
      setError(err.message || 'Failed to connect to the service. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGeneratePlan = async () => {
    setLoading(true);
    setError(null);
    setReviewMode(false);

    try {
      const response = await fetch('/api/analyze-prescription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, image, verifiedText: extractedText }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Something went wrong while analyzing.');
      }

      setResult(data.result);
      saveToHistory(data.result);
    } catch (err: any) {
      setError(err.message || 'Failed to connect to the service. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleRewrite = async () => {
    if (!rewriteInstruction.trim() || !result) {
      return;
    }

    setRewriting(true);
    setError(null);

    try {
      const response = await fetch('/api/rewrite-schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentResult: result, instruction: rewriteInstruction }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Something went wrong while rewriting.');
      }

      setResult(data.result);
      setRewriteInstruction('');
      
      // Update the latest history item if we're in 'new' mode
      if (viewMode === 'new' && history.length > 0) {
         const newHistory = [...history];
         newHistory[0] = { ...newHistory[0], result: data.result };
         setHistory(newHistory);
         localStorage.setItem('prescriptionHistory', JSON.stringify(newHistory));
      }
    } catch (err: any) {
      setError(err.message || 'Failed to rewrite the schedule.');
    } finally {
      setRewriting(false);
    }
  };

  const reset = () => {
    setText('');
    setImage(null);
    setResult(null);
    setError(null);
    setExtractedText('');
    setReviewMode(false);
    setViewMode('new');
    setSelectedHistory(null);
  };

  const viewHistoryItem = (item: HistoryItem) => {
    setSelectedHistory(item);
    setViewMode('detail');
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] font-sans selection:bg-[#3478F6]/20 overflow-hidden relative flex flex-col items-center overflow-y-auto">
      <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] bg-sky-200 opacity-20 rounded-full blur-[100px] pointer-events-none fixed"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[400px] h-[400px] bg-blue-200 opacity-20 rounded-full blur-[80px] pointer-events-none fixed"></div>
      
      <div className="w-full flex justify-end px-4 pt-4 sm:px-6 relative z-20 max-w-4xl">
        {viewMode !== 'history' && history.length > 0 && (
          <button 
            onClick={() => setViewMode('history')}
            className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest px-4 py-2 rounded-full border border-[#E2E8F0] hover:bg-[#E2E8F0] text-[#3478F6] transition-colors bg-white/60 shadow-sm"
          >
            <Clock size={14} /> View History
          </button>
        )}
        {viewMode === 'history' && (
          <button 
            onClick={() => setViewMode('new')}
            className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest px-4 py-2 rounded-full border border-[#E2E8F0] hover:bg-[#E2E8F0] text-[#3478F6] transition-colors bg-white/60 shadow-sm"
          >
            <Activity size={14} /> New Analysis
          </button>
        )}
      </div>

      <div className="relative z-10 w-full max-w-4xl flex flex-col items-center min-h-screen p-4 sm:p-6 lg:p-8 pt-0">
        <header className="w-full max-w-2xl mb-10 text-center pt-6">
          {viewMode === 'new' && (
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: "easeOut" }}>
              <div className="inline-flex items-center justify-center mb-6">
                <svg width="64" height="64" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className="drop-shadow-[0_8px_16px_rgba(52,120,246,0.2)]">
                  <rect width="48" height="48" rx="16" fill="url(#paint0_linear)" />
                  <rect x="10" y="18" width="28" height="12" rx="2" fill="white" />
                  <rect x="18" y="10" width="12" height="28" rx="2" fill="white" />
                  <path d="M24 38 Q 23 28 27 24" stroke="#2563EB" strokeWidth="2.5" strokeLinecap="round" fill="none" />
                  <path d="M 23 30 Q 14 31 14 23 Q 21 20 23 30 Z" fill="#2563EB" />
                  <path d="M 25 28 Q 28 17 35 19 Q 35 25 25 28 Z" fill="#2563EB" />
                  <path d="M 31 16 Q 31 11 36 11 Q 37 15 31 16 Z" fill="#DBEAFE" />
                  <defs>
                    <linearGradient id="paint0_linear" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#60A5FA" />
                      <stop offset="1" stopColor="#2563EB" />
                    </linearGradient>
                  </defs>
                </svg>
              </div>
              <p className="text-[11px] font-semibold tracking-[0.25em] text-[#3478F6] uppercase mb-3">Digital Care Assistant</p>
              <h1 className="text-4xl sm:text-5xl font-serif italic text-slate-800 mb-4 tracking-tight drop-shadow-sm">Patient Care</h1>
              <p className="text-lg text-slate-500 font-medium max-w-lg mx-auto leading-relaxed">
                Seamlessly understand your prescriptions, precautions, and schedules with AI.
              </p>
            </motion.div>
          )}
          {viewMode === 'history' && (
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4 }}>
               <div className="inline-flex items-center justify-center p-4 mb-5 rounded-full bg-blue-50 text-blue-600 shadow-inner">
                <Clock size={32} strokeWidth={1.5} />
              </div>
              <h1 className="text-4xl font-serif italic text-slate-800 mb-2 tracking-tight">Your History</h1>
              <p className="text-lg text-slate-500 font-medium">Revisit past medical plans.</p>
            </motion.div>
          )}
        </header>

        <main className="w-full max-w-3xl flex-1 relative z-20">
        <AnimatePresence mode="wait">
          {viewMode === 'history' && (
             <motion.div
              key="history-view"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-4 w-full"
             >
                {history.length === 0 ? (
                  <div className="bg-white/60 backdrop-blur-xl rounded-[2rem] p-16 text-center shadow-sm shadow-blue-900/5 border border-white flex flex-col items-center">
                    <div className="bg-blue-50 text-blue-200 p-4 rounded-full mb-4">
                      <FileText size={32} />
                    </div>
                    <h3 className="text-xl font-medium text-slate-800 mb-2">No past records</h3>
                    <p className="text-slate-500">Your prescription history will appear here once you analyze one.</p>
                  </div>
                ) : (
                  <div className="grid gap-4">
                    {history.map((item) => (
                      <motion.div 
                        key={item.id} 
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        onClick={() => viewHistoryItem(item)}
                        className="group bg-white/70 backdrop-blur-xl rounded-[1.5rem] p-5 shadow-sm shadow-blue-500/5 border border-white cursor-pointer hover:bg-white transition-all flex flex-row items-center gap-5 hover:shadow-md hover:-translate-y-[2px]"
                      >
                        <div className="w-16 h-16 shrink-0 bg-slate-50 rounded-2xl flex items-center justify-center border border-slate-100 overflow-hidden shadow-inner group-hover:border-blue-100 group-hover:bg-blue-50/50 transition-colors">
                          {item.image ? (
                            <img src={item.image} alt="Thumbnail" className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform" />
                          ) : (
                            <FileText size={24} className="text-slate-400 group-hover:text-blue-400 transition-colors" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-slate-800 mb-1 truncate text-lg">
                            {new Date(item.date).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                          </p>
                          <p className="text-[11px] text-slate-500 uppercase tracking-widest font-semibold flex items-center gap-1.5">
                             <Clock size={12} className="text-slate-400" />
                            {new Date(item.date).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                        <div className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center group-hover:bg-blue-50 group-hover:text-blue-600 text-slate-300 transition-colors">
                          <ChevronLeft size={20} className="rotate-180" />
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
             </motion.div>
          )}

          {viewMode === 'detail' && selectedHistory && (
             <motion.div
              key="detail-view"
              initial={{ opacity: 0, y: 30, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.98 }}
              transition={{ duration: 0.4, ease: "easeOut" }}
              className="bg-white/90 backdrop-blur-2xl rounded-[2.5rem] p-6 sm:p-10 lg:p-12 shadow-2xl shadow-blue-900/10 border border-white/60 overflow-hidden w-full relative z-20 mb-8 max-w-3xl mx-auto"
            >
              <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-blue-400 via-sky-300 to-blue-500"></div>
              
              <div className="flex flex-row items-center justify-between mb-8 pb-6 border-b border-slate-100">
                <div>
                  <h2 className="text-3xl font-serif italic text-slate-800 tracking-tight mb-2">Health Plan</h2>
                  <p className="text-sm text-slate-500 font-medium">
                     {new Date(selectedHistory.date).toLocaleString(undefined, {
                       weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute:'2-digit'
                     })}
                  </p>
                </div>
                <button
                  onClick={() => setViewMode('history')}
                  className="text-[12px] font-bold uppercase tracking-widest px-5 py-2.5 rounded-full border border-slate-200 hover:border-blue-200 hover:bg-blue-50 text-blue-600 transition-all bg-white shadow-sm hover:shadow active:scale-95 flex items-center gap-1"
                >
                  <ChevronLeft size={16} /> Back
                </button>
              </div>

              <div className="markdown-body text-slate-800">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {selectedHistory.result}
                </ReactMarkdown>
              </div>
            </motion.div>
          )}

          {viewMode === 'new' && !result && !loading && !reviewMode && (
            <motion.div
              key="new-view"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="bg-white/80 backdrop-blur-2xl rounded-[2.5rem] p-6 sm:p-10 shadow-2xl shadow-blue-900/10 border border-white/60 relative z-20 w-full max-w-2xl mx-auto"
            >
              {error && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="mb-6 overflow-hidden">
                  <div className="p-4 rounded-2xl bg-red-50 text-red-700 flex flex-row items-center gap-3 border border-red-100 shadow-sm">
                    <AlertCircle size={20} className="shrink-0" />
                    <p className="text-sm font-medium">{error}</p>
                  </div>
                </motion.div>
              )}

              <div className="space-y-8">
                {/* Image Upload Section */}
                <div className="group">
                  <h2 className="text-[12px] font-bold uppercase tracking-widest text-slate-800 mb-4 flex items-center gap-2">
                    <ImageIcon size={16} className="text-blue-500" /> Photo of Prescription
                  </h2>
                  
                  {!image ? (
                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={handleDrop}
                      onClick={() => fileInputRef.current?.click()}
                      className="border-2 border-dashed border-slate-200 rounded-3xl p-10 text-center cursor-pointer hover:border-blue-300 hover:bg-blue-50/50 transition-all duration-300 flex flex-col items-center justify-center gap-4 group-hover:shadow-inner"
                    >
                      <div className="p-4 bg-white shadow-sm border border-slate-100 rounded-2xl text-blue-500 group-hover:scale-110 transition-transform duration-300">
                        <Upload size={28} />
                      </div>
                      <div>
                        <p className="text-[14px] text-slate-800 font-bold mb-1">Click to upload or drag & drop</p>
                        <p className="text-[12px] text-slate-500 font-medium">Accepts JPG or PNG files</p>
                      </div>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        ref={fileInputRef}
                        onChange={handleImageUpload}
                      />
                    </div>
                  ) : (
                    <div className="relative rounded-3xl overflow-hidden border border-slate-200 bg-slate-50 shadow-inner group-hover:shadow-md transition-shadow">
                      <img src={image} alt="Prescription" className="w-full max-h-72 object-contain" />
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/5 transition-colors pointer-events-none" />
                      <button
                         onClick={() => setImage(null)}
                         className="absolute top-4 right-4 bg-white/90 hover:bg-red-50 hover:text-red-600 text-slate-700 px-4 py-2 rounded-full text-sm font-semibold backdrop-blur-md transition-all shadow-sm flex items-center gap-2"
                      >
                         Change Image
                      </button>
                    </div>
                  )}
                </div>

                <div className="relative flex items-center py-2">
                   <div className="flex-grow border-t border-slate-200"></div>
                   <span className="flex-shrink-0 mx-4 text-slate-400 text-xs font-semibold uppercase tracking-widest">or add manually</span>
                   <div className="flex-grow border-t border-slate-200"></div>
                </div>

                {/* Text input section */}
                <div>
                  <h2 className="text-[12px] font-bold uppercase tracking-widest text-slate-800 mb-4 flex items-center gap-2">
                    <FileText size={16} className="text-blue-500" /> Typed Details
                  </h2>
                  <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Type or paste prescription details here if you prefer..."
                    className="w-full min-h-[140px] p-5 rounded-3xl bg-slate-50/50 border border-slate-200 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-400 resize-y transition-all text-slate-800 font-medium placeholder:text-slate-400 leading-relaxed shadow-inner"
                  />
                </div>

                <button
                  onClick={handleAnalyze}
                  disabled={!text.trim() && !image}
                  className="w-full bg-gradient-to-b from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 disabled:opacity-50 disabled:grayscale disabled:cursor-not-allowed text-white text-lg font-semibold py-4 rounded-[1.5rem] shadow-[0_8px_20px_rgba(37,99,235,0.25)] hover:shadow-[0_12px_24px_rgba(37,99,235,0.35)] active:scale-[0.99] transition-all duration-300 flex items-center justify-center gap-3 border border-blue-400/20"
                >
                  <CheckCircle size={22} className="opacity-90" />
                  Read Prescription
                </button>
              </div>
            </motion.div>
          )}

          {viewMode === 'new' && reviewMode && !loading && (
            <motion.div
              key="review-view"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="bg-white/80 backdrop-blur-2xl rounded-[2.5rem] p-6 sm:p-10 shadow-2xl shadow-blue-900/10 border border-white/60 relative z-20 w-full max-w-2xl mx-auto"
            >
              <div className="space-y-6">
                <div>
                   <h2 className="text-2xl font-serif italic text-slate-800 tracking-tight mb-2">Verify Medications</h2>
                   <p className="text-sm text-slate-500 font-medium leading-relaxed">Doctor's handwriting can be hard to read. Please review the extracted text and correct any mistakes before generating your plan.</p>
                </div>
                
                <textarea
                  value={extractedText}
                  onChange={(e) => setExtractedText(e.target.value)}
                  className="w-full min-h-[300px] p-5 rounded-2xl bg-slate-50/70 border border-slate-200 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-400 resize-y transition-all text-slate-800 font-medium leading-relaxed shadow-inner font-mono text-[13px]"
                />

                <div className="flex gap-4 pt-2">
                  <button
                    onClick={() => setReviewMode(false)}
                    className="w-1/3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-lg font-semibold py-4 rounded-[1.5rem] transition-all duration-300"
                  >
                    Back
                  </button>
                  <button
                    onClick={handleGeneratePlan}
                    className="w-2/3 bg-gradient-to-b from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white text-lg font-semibold py-4 rounded-[1.5rem] shadow-[0_8px_20px_rgba(37,99,235,0.25)] hover:shadow-[0_12px_24px_rgba(37,99,235,0.35)] active:scale-[0.99] transition-all duration-300 flex items-center justify-center gap-3 border border-blue-400/20"
                  >
                    <CheckCircle size={22} className="opacity-90" />
                    Generate Plan
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {viewMode === 'new' && loading && (
            <motion.div
              key="loading-view"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="flex flex-col items-center justify-center p-12 text-center relative z-20"
            >
              <Loader2 size={48} className="text-[#3478F6] animate-spin mb-6" />
              <h2 className="text-2xl font-serif italic text-[#1A3B7B] mb-2">Analyzing</h2>
              <p className="text-[#64748B] font-medium h-6 animate-pulse text-sm">
                {LOADING_MESSAGES[loadingMsgIdx]}
              </p>
            </motion.div>
          )}

          {viewMode === 'new' && result && !loading && (
             <motion.div
              key="result-view"
              initial={{ opacity: 0, y: 30, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.4, ease: "easeOut" }}
              className="bg-white/90 backdrop-blur-2xl rounded-[2.5rem] p-6 sm:p-10 lg:p-12 shadow-2xl shadow-blue-900/10 border border-white/60 overflow-hidden w-full relative z-20 mb-8 max-w-3xl mx-auto"
            >
              <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-blue-400 via-sky-300 to-blue-500"></div>
              
              <div className="flex flex-row items-center justify-between mb-8 pb-6 border-b border-slate-100">
                <h2 className="text-3xl font-serif italic text-slate-800 tracking-tight">Your Health Plan</h2>
                <button
                  onClick={reset}
                  className="text-[12px] font-bold uppercase tracking-widest px-5 py-2.5 rounded-full border border-slate-200 hover:border-blue-200 hover:bg-blue-50 text-blue-600 transition-all bg-white shadow-sm hover:shadow active:scale-95 flex items-center gap-2"
                >
                  <Activity size={14} /> New Analysis
                </button>
              </div>

              <div className="markdown-body text-slate-800">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {result}
                </ReactMarkdown>
              </div>

              {error && (
                <div className="mt-6 p-4 rounded-2xl bg-red-50 text-red-700 flex flex-row items-center gap-3 border border-red-100 shadow-sm">
                  <AlertCircle size={20} className="shrink-0" />
                  <p className="text-sm font-medium">{error}</p>
                </div>
              )}

              <div className="mt-10 pt-8 border-t border-slate-100">
                <h3 className="text-sm font-bold uppercase tracking-widest text-slate-800 mb-3">Adjust Dosages & Timings</h3>
                <p className="text-sm text-slate-500 mb-4">Want to change the schedule based on your routine? Let us know!</p>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={rewriteInstruction}
                    onChange={(e) => setRewriteInstruction(e.target.value)}
                    placeholder="e.g. My lunch is at 3 PM, re-adjust timings"
                    className="flex-1 px-4 py-3 rounded-2xl bg-slate-50 border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-all text-slate-800 placeholder:text-slate-400"
                    disabled={rewriting}
                  />
                  <button
                    onClick={handleRewrite}
                    disabled={!rewriteInstruction.trim() || rewriting}
                    className="px-6 py-3 rounded-2xl bg-blue-100 hover:bg-blue-200 text-blue-700 font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    {rewriting ? (
                       <><Loader2 size={18} className="animate-spin" /> Rewriting...</>
                    ) : (
                       <>Rewrite</>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="mt-auto mb-6 pt-4 text-center text-[10px] text-[#64748B] leading-relaxed max-w-3xl mx-auto italic relative z-20 border-t border-[#E2E8F0] w-full">
        <p>Patient Care is an AI assistant to help you understand your prescription. It is not a substitute for professional medical advice. Always follow your doctor's instructions.</p>
      </footer>
      </div>
    </div>
  );
}

