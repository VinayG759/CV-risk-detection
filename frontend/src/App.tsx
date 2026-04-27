import { useState, useEffect, useRef, useCallback, DragEvent } from 'react'

const API = 'http://localhost:8000'

interface Detection {
  label: 'DEFECTIVE' | 'NORMAL'
  confidence: number
  timestamp: string
}

function useClock() {
  const [time, setTime] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setTime(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return time
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function formatDate(d: Date) {
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
}

function ClockDisplay() {
  const t = useClock()
  return (
    <div className="text-right">
      <div className="text-white font-mono text-base font-semibold leading-none"
        style={{ fontFeatureSettings: "'tnum'" }}>
        {t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
      </div>
      <div className="text-slate-500 text-xs mt-0.5">{formatDate(t)}</div>
    </div>
  )
}

function StatusDot({ online }: { online: boolean | null }) {
  const color = online === null ? 'bg-yellow-400' : online ? 'bg-emerald-400' : 'bg-red-500'
  const pulse = online === null || online ? 'animate-pulse' : ''
  return (
    <div className="flex items-center gap-2">
      <span className="relative flex h-2 w-2">
        <span className={`${pulse} absolute inline-flex h-full w-full rounded-full opacity-60 ${color}`} />
        <span className={`relative inline-flex h-2 w-2 rounded-full ${color}`} />
      </span>
      <span className="text-slate-500 text-xs">
        {online === null ? 'Connecting…' : online ? 'Online' : 'Offline'}
      </span>
    </div>
  )
}

function ConfidenceRing({ value, isDefective }: { value: number; isDefective: boolean }) {
  const r = 26
  const circumference = 2 * Math.PI * r
  const dash = (value / 100) * circumference
  const color = isDefective ? '#f87171' : '#34d399'
  const track = isDefective ? 'rgba(248,113,113,0.08)' : 'rgba(52,211,153,0.08)'
  return (
    <div className="relative flex items-center justify-center" style={{ width: 68, height: 68 }}>
      <svg width="68" height="68" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx="34" cy="34" r={r} fill="none" stroke={track} strokeWidth="3.5" />
        <circle
          cx="34" cy="34" r={r}
          fill="none"
          stroke={color}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference}`}
          style={{
            transition: 'stroke-dasharray 1s ease-out',
            filter: `drop-shadow(0 0 4px ${color})`,
          }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className={`text-xs font-bold ${isDefective ? 'text-red-400' : 'text-emerald-400'}`}
          style={{ fontFeatureSettings: "'tnum'" }}>
          {value}%
        </span>
      </div>
    </div>
  )
}

function StatCard({
  label, value, sub, icon, accentClass, glowColor,
}: {
  label: string
  value: string | number
  sub?: string
  icon: React.ReactNode
  accentClass: string
  glowColor: string
}) {
  return (
    <div
      className="relative bg-slate-900/80 border border-slate-800/70 rounded-xl overflow-hidden
        transition-all duration-300 cursor-default hover:-translate-y-0.5"
      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.boxShadow = `0 8px 28px ${glowColor}` }}
      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.boxShadow = '' }}
    >
      <div className={`h-0.5 w-full ${accentClass}`} />
      <div className="p-4 flex items-center gap-3">
        <div className="shrink-0">{icon}</div>
        <div className="min-w-0">
          <div className="text-slate-500 text-xs truncate mb-0.5">{label}</div>
          <div className="text-white font-bold text-2xl leading-tight"
            style={{ fontFeatureSettings: "'tnum'" }}>{value}</div>
          {sub && <div className="text-slate-600 text-xs">{sub}</div>}
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const [online, setOnline] = useState<boolean | null>(null)
  const [dragging, setDragging] = useState(false)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<Detection | null>(null)
  const [log, setLog] = useState<Detection[]>([])
  const [preview, setPreview] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const totalScans = log.length
  const defectsFound = log.filter(e => e.label === 'DEFECTIVE').length
  const defectRate = totalScans > 0 ? ((defectsFound / totalScans) * 100).toFixed(1) : '0.0'

  useEffect(() => {
    const check = async () => {
      try {
        const res = await fetch(`${API}/health`, { signal: AbortSignal.timeout(3000) })
        setOnline(res.ok)
      } catch { setOnline(false) }
    }
    check()
    const id = setInterval(check, 5000)
    return () => clearInterval(id)
  }, [])

  const fetchLog = useCallback(async () => {
    try {
      const res = await fetch(`${API}/risk-log`)
      if (res.ok) setLog(await res.json())
    } catch {}
  }, [])

  useEffect(() => { fetchLog() }, [fetchLog])

  const runDetection = async (file: File) => {
    if (!file.type.startsWith('image/')) { setError('Please upload a valid image file.'); return }
    setError(null); setLoading(true); setResult(null)
    setPreview(URL.createObjectURL(file))
    const form = new FormData()
    form.append('file', file)
    try {
      const res = await fetch(`${API}/detect`, { method: 'POST', body: form })
      if (!res.ok) throw new Error(`Server error ${res.status}`)
      const data: Detection = await res.json()
      setResult(data)
      setLog(prev => [data, ...prev].slice(0, 20))
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Detection failed. Is the backend running?')
    } finally { setLoading(false) }
  }

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) runDetection(file)
    e.target.value = ''
  }

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault(); setDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) runDetection(file)
  }

  const isDefective = result?.label === 'DEFECTIVE'

  return (
    <div className="min-h-screen text-slate-100 flex flex-col" style={{
      background: '#070b12',
      backgroundImage: 'radial-gradient(circle, rgba(148,163,184,0.055) 1px, transparent 1px)',
      backgroundSize: '24px 24px',
    }}>

      <style>{`
        @keyframes borderGlow {
          0%, 100% { opacity: 0.45; }
          50% { opacity: 1; }
        }
        @keyframes pulseRed {
          0%, 100% {
            box-shadow: 0 0 20px 3px rgba(239,68,68,0.12), inset 0 0 24px rgba(239,68,68,0.03);
            border-color: rgba(239,68,68,0.4);
          }
          50% {
            box-shadow: 0 0 44px 10px rgba(239,68,68,0.28), inset 0 0 32px rgba(239,68,68,0.07);
            border-color: rgba(248,113,113,0.8);
          }
        }
        @keyframes steadyGreen {
          0%, 100% { box-shadow: 0 0 20px 4px rgba(16,185,129,0.12); }
          50% { box-shadow: 0 0 32px 8px rgba(16,185,129,0.22); }
        }
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(10px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes scanPulse {
          0%, 100% { opacity: 0.38; transform: scale(1); }
          50% { opacity: 0.65; transform: scale(1.04); }
        }
        @keyframes liveBlink {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.15; }
        }
        .log-scroll::-webkit-scrollbar { width: 3px; }
        .log-scroll::-webkit-scrollbar-track { background: transparent; }
        .log-scroll::-webkit-scrollbar-thumb { background: rgba(100,116,139,0.25); border-radius: 2px; }
        .log-scroll::-webkit-scrollbar-thumb:hover { background: rgba(100,116,139,0.45); }
      `}</style>

      {/* ── Header ── */}
      <header className="relative bg-linear-to-r from-slate-900 via-slate-900 to-slate-950 px-8 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
              style={{
                background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
                boxShadow: '0 0 18px rgba(59,130,246,0.55), 0 2px 6px rgba(0,0,0,0.5)',
              }}>
              <span className="text-white font-bold text-xs tracking-tight">CV</span>
            </div>
            <div className="flex items-baseline gap-2">
              <h1 className="text-white font-semibold text-sm">CV Risk Detection System</h1>
              <span className="text-slate-600 text-xs font-mono">v1.0</span>
            </div>
            <div className="w-px h-4 bg-slate-800 mx-1" />
            <p className="text-slate-600 text-xs">Supply Chain Quality Control</p>
          </div>
          <div className="flex items-center gap-5">
            <StatusDot online={online} />
            <div className="w-px h-6 bg-slate-800" />
            <ClockDisplay />
          </div>
        </div>
        {/* Blue accent line */}
        <div className="absolute bottom-0 left-0 right-0 h-px" style={{
          background: 'linear-gradient(to right, transparent 0%, rgba(59,130,246,0.55) 30%, rgba(99,102,241,0.45) 60%, transparent 100%)',
          animation: 'borderGlow 4s ease-in-out infinite',
        }} />
      </header>

      {/* ── Main ── */}
      <main className="h-[calc(100vh-57px)] max-w-7xl w-full mx-auto px-8 py-6 flex gap-6 overflow-hidden">

        {/* ── Left column ── */}
        <div className="flex-1 min-w-0 h-full flex flex-col gap-4">

          {/* Upload zone */}
          <div>
            <p className="text-xs font-medium text-slate-600 uppercase tracking-widest mb-2">Image Input</p>
            <div
              onClick={() => !loading && fileRef.current?.click()}
              onDragOver={e => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className="relative cursor-pointer rounded-xl overflow-hidden transition-all duration-300 group"
              style={{
                height: 296,
                border: dragging
                  ? '1.5px solid rgba(96,165,250,0.9)'
                  : preview
                  ? '1px solid rgba(51,65,85,0.7)'
                  : '1px dashed rgba(59,130,246,0.28)',
                background: preview
                  ? '#0d1524'
                  : dragging
                  ? 'rgba(23,37,84,0.2)'
                  : 'rgba(10,16,28,0.7)',
                boxShadow: dragging
                  ? '0 0 32px rgba(96,165,250,0.12), inset 0 0 24px rgba(96,165,250,0.04)'
                  : 'none',
                animation: !preview && !dragging ? 'borderGlow 3s ease-in-out infinite' : 'none',
              }}
            >
              {/* Dot grid overlay */}
              {!preview && (
                <div className="absolute inset-0 pointer-events-none" style={{
                  backgroundImage: 'radial-gradient(circle, rgba(148,163,184,0.07) 1px, transparent 1px)',
                  backgroundSize: '18px 18px',
                }} />
              )}

              {preview ? (
                <img src={preview} alt="uploaded" className="w-full h-full object-contain p-3" />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 select-none">
                  {/* Crosshair/scan icon */}
                  <div style={{ animation: 'scanPulse 2.8s ease-in-out infinite' }}>
                    <svg width="60" height="60" viewBox="0 0 64 64" fill="none"
                      stroke="currentColor" strokeLinecap="round"
                      className={`transition-colors duration-300 ${dragging ? 'text-blue-400' : 'text-slate-600 group-hover:text-blue-500/70'}`}>
                      <path strokeWidth="2" d="M8 20 L8 8 L20 8" />
                      <path strokeWidth="2" d="M44 8 L56 8 L56 20" />
                      <path strokeWidth="2" d="M56 44 L56 56 L44 56" />
                      <path strokeWidth="2" d="M20 56 L8 56 L8 44" />
                      <circle cx="32" cy="32" r="7" strokeWidth="1.5" opacity="0.55" />
                      <line x1="32" y1="21" x2="32" y2="25" strokeWidth="1.5" />
                      <line x1="32" y1="39" x2="32" y2="43" strokeWidth="1.5" />
                      <line x1="21" y1="32" x2="25" y2="32" strokeWidth="1.5" />
                      <line x1="39" y1="32" x2="43" y2="32" strokeWidth="1.5" />
                    </svg>
                  </div>
                  <div className="text-center">
                    <p className={`text-sm font-medium transition-colors duration-300
                      ${dragging ? 'text-blue-300' : 'text-slate-400 group-hover:text-slate-300'}`}>
                      Drag & drop to analyze
                    </p>
                    <p className="text-slate-600 text-xs mt-1">Supports JPG, PNG</p>
                  </div>
                  {/* Feature pills */}
                  <div className="flex items-center gap-2">
                    {['⚡ Instant Analysis', '🎯 86.96% Accuracy', '📊 Live Logging'].map(pill => (
                      <span key={pill}
                        className="px-2.5 py-1 rounded-full text-xs text-slate-600 border border-slate-800/80"
                        style={{ background: 'rgba(15,23,42,0.6)' }}>
                        {pill}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {loading && (
                <div className="absolute inset-0 backdrop-blur-sm flex flex-col items-center justify-center gap-3"
                  style={{ background: 'rgba(7,11,18,0.82)' }}>
                  <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"
                    style={{ boxShadow: '0 0 14px rgba(59,130,246,0.45)' }} />
                  <p className="text-slate-500 text-xs tracking-widest uppercase">Analyzing…</p>
                </div>
              )}
            </div>

            {preview && !loading && (
              <button onClick={() => fileRef.current?.click()}
                className="mt-1.5 text-xs text-slate-600 hover:text-blue-400 transition-colors">
                + Upload a different image
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFileChange} />
            {error && <p className="mt-2 text-xs text-red-400">{error}</p>}
          </div>

          {/* Detection result */}
          {result ? (
            <div className="flex-1 rounded-xl border p-6 relative overflow-hidden"
              style={{
                animation: isDefective
                  ? 'pulseRed 2s ease-in-out infinite, fadeUp 0.4s ease-out'
                  : 'steadyGreen 3s ease-in-out infinite, fadeUp 0.4s ease-out',
                background: isDefective
                  ? 'linear-gradient(135deg, rgba(120,20,20,0.22) 0%, rgba(10,16,28,0.97) 55%)'
                  : 'linear-gradient(135deg, rgba(6,68,50,0.22) 0%, rgba(10,16,28,0.97) 55%)',
                borderColor: isDefective ? 'rgba(239,68,68,0.38)' : 'rgba(16,185,129,0.38)',
              }}>

              {/* Faded background icon */}
              <div className="absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ opacity: 0.035 }}>
                {isDefective ? (
                  <svg width="180" height="180" fill="none" stroke="currentColor"
                    viewBox="0 0 24 24" className="text-red-400">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1}
                      d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                  </svg>
                ) : (
                  <svg width="180" height="180" fill="none" stroke="currentColor"
                    viewBox="0 0 24 24" className="text-emerald-400">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1}
                      d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                )}
              </div>

              <div className="relative z-10">
                <div className="flex items-start justify-between mb-5">
                  <div>
                    <p className="text-slate-600 text-xs uppercase tracking-widest mb-1">Detection Result</p>
                    <span
                      className={`text-3xl font-black tracking-tight ${isDefective ? 'text-red-400' : 'text-emerald-400'}`}
                      style={{
                        textShadow: isDefective
                          ? '0 0 24px rgba(248,113,113,0.45)'
                          : '0 0 24px rgba(52,211,153,0.45)',
                      }}>
                      {result.label}
                    </span>
                    <div className="flex items-center gap-2 mt-2">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                        isDefective
                          ? 'bg-red-950/50 text-red-300 border-red-800/50'
                          : 'bg-emerald-950/50 text-emerald-300 border-emerald-800/50'
                      }`}>
                        Risk Level: {isDefective ? 'HIGH' : 'LOW'}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-xs border ${
                        isDefective
                          ? 'bg-red-950/30 text-red-400 border-red-900/40'
                          : 'bg-emerald-950/30 text-emerald-400 border-emerald-900/40'
                      }`}>
                        {isDefective ? 'Action Required' : 'Passed'}
                      </span>
                    </div>
                  </div>
                  <ConfidenceRing value={result.confidence} isDefective={isDefective} />
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-baseline">
                    <span className="text-slate-600 text-xs uppercase tracking-widest">Confidence</span>
                    <span className={`text-lg font-bold ${isDefective ? 'text-red-300' : 'text-emerald-300'}`}
                      style={{ fontFeatureSettings: "'tnum'" }}>
                      {result.confidence}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full overflow-hidden"
                    style={{ background: 'rgba(15,23,42,0.9)' }}>
                    <div
                      className={`h-full rounded-full transition-all duration-1000 ease-out ${
                        isDefective ? 'bg-linear-to-r from-red-800 to-red-500' : 'bg-linear-to-r from-emerald-800 to-emerald-400'
                      }`}
                      style={{
                        width: `${result.confidence}%`,
                        boxShadow: isDefective ? '0 0 8px rgba(239,68,68,0.5)' : '0 0 8px rgba(16,185,129,0.5)',
                      }}
                    />
                  </div>
                </div>

                <p className="text-slate-700 text-xs mt-4" style={{ fontFeatureSettings: "'tnum'" }}>
                  Scanned at {formatTime(result.timestamp)}
                </p>
              </div>
            </div>
          ) : !loading && (
            <div className="flex-1 rounded-xl border border-dashed border-slate-800/50
              flex items-center justify-center"
              style={{ background: 'rgba(10,16,28,0.4)' }}>
              <p className="text-slate-700 text-sm">Detection result will appear here after upload</p>
            </div>
          )}
        </div>

        {/* ── Right column ── */}
        <div className="w-80 shrink-0 h-full flex flex-col gap-4">

          {/* Stats */}
          <div>
            <p className="text-xs font-medium text-slate-600 uppercase tracking-widest mb-3">Live Statistics</p>
            <div className="grid grid-cols-2 gap-3">
              <StatCard
                label="Total Scans"
                value={totalScans}
                accentClass="bg-blue-500"
                glowColor="rgba(59,130,246,0.15)"
                icon={
                  <div className="w-9 h-9 rounded-lg bg-blue-950/60 border border-blue-900/40
                    flex items-center justify-center">
                    <svg className="w-4 h-4 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
                        d="M3.75 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 013.75 9.375v-4.5zM3.75 14.625c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 01-1.125-1.125v-4.5zM13.5 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0113.5 9.375v-4.5z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
                        d="M6.75 6.75h.75v.75h-.75v-.75zM6.75 16.5h.75v.75h-.75v-.75zM16.5 6.75h.75v.75h-.75v-.75zM13.5 13.5h.75v.75h-.75v-.75zM13.5 19.5h.75v.75h-.75v-.75zM19.5 13.5h.75v.75h-.75v-.75zM19.5 19.5h.75v.75h-.75v-.75zM16.5 16.5h.75v.75h-.75v-.75z" />
                    </svg>
                  </div>
                }
              />
              <StatCard
                label="Defects Found"
                value={defectsFound}
                accentClass="bg-red-500"
                glowColor="rgba(239,68,68,0.15)"
                icon={
                  <div className="w-9 h-9 rounded-lg bg-red-950/60 border border-red-900/40
                    flex items-center justify-center">
                    <svg className="w-4 h-4 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
                        d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                    </svg>
                  </div>
                }
              />
              <StatCard
                label="Defect Rate"
                value={`${defectRate}%`}
                accentClass="bg-orange-500"
                glowColor="rgba(249,115,22,0.15)"
                icon={
                  <div className="w-9 h-9 rounded-lg bg-orange-950/60 border border-orange-900/40
                    flex items-center justify-center">
                    <svg className="w-4 h-4 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
                        d="M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941" />
                    </svg>
                  </div>
                }
              />
              <StatCard
                label="Model Accuracy"
                value="86.96%"
                sub="Validation"
                accentClass="bg-emerald-500"
                glowColor="rgba(16,185,129,0.15)"
                icon={
                  <div className="w-9 h-9 rounded-lg bg-emerald-950/60 border border-emerald-900/40
                    flex items-center justify-center">
                    <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
                        d="M9 12.75L11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 010 3.86A3.745 3.745 0 0115 21c-.68 0-1.3-.198-1.84-.542a3.745 3.745 0 01-3.622 0A3.745 3.745 0 015 21a3.745 3.745 0 01-2.407-3.13 3.745 3.745 0 010-3.859A3.745 3.745 0 013 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 010-3.86A3.745 3.745 0 019 3c.68 0 1.3.198 1.84.542a3.745 3.745 0 013.622 0A3.745 3.745 0 0119 3a3.745 3.745 0 012.407 3.13 3.745 3.745 0 010 3.858A3.745 3.745 0 0121 12z" />
                    </svg>
                  </div>
                }
              />
            </div>
          </div>

          {/* Risk log */}
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <p className="text-xs font-medium text-slate-600 uppercase tracking-widest">Risk Log</p>
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500"
                    style={{ animation: 'liveBlink 1.2s ease-in-out infinite' }} />
                  <span className="text-red-500 text-xs font-bold tracking-widest">LIVE</span>
                </span>
              </div>
              <span className="text-xs text-slate-700 font-mono"
                style={{ fontFeatureSettings: "'tnum'" }}>
                {log.length} / 20
              </span>
            </div>

            <div className="flex-1 rounded-xl border border-slate-800/50 overflow-hidden min-h-0"
              style={{ background: 'rgba(10,16,28,0.6)' }}>
              {log.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full gap-3 px-6">
                  <svg width="44" height="44" viewBox="0 0 64 64" fill="none"
                    stroke="currentColor" strokeLinecap="round"
                    className="text-slate-700" strokeWidth="1.5">
                    <path d="M8 20 L8 8 L20 8" />
                    <path d="M44 8 L56 8 L56 20" />
                    <path d="M56 44 L56 56 L44 56" />
                    <path d="M20 56 L8 56 L8 44" />
                    <circle cx="32" cy="32" r="8" opacity="0.35" />
                    <line x1="32" y1="20" x2="32" y2="24" />
                    <line x1="32" y1="40" x2="32" y2="44" />
                    <line x1="20" y1="32" x2="24" y2="32" />
                    <line x1="40" y1="32" x2="44" y2="32" />
                  </svg>
                  <div className="text-center">
                    <p className="text-slate-600 text-sm font-medium">Awaiting first scan…</p>
                    <p className="text-slate-700 text-xs mt-0.5">Upload an image to begin</p>
                  </div>
                </div>
              ) : (
                <div className="h-full overflow-y-auto log-scroll">
                  {log.map((entry, i) => {
                    const def = entry.label === 'DEFECTIVE'
                    return (
                      <div key={i}
                        className={`flex items-center gap-2.5 px-4 py-2.5 border-b border-slate-800/30
                          last:border-0 transition-colors
                          ${i % 2 !== 0 ? 'bg-slate-900/20' : ''}
                          ${def ? 'hover:bg-red-950/12' : 'hover:bg-emerald-950/12'}`}>
                        <div className={`w-0.5 h-7 rounded-full shrink-0 ${def ? 'bg-red-500' : 'bg-emerald-500'}`}
                          style={{
                            boxShadow: def ? '0 0 6px rgba(239,68,68,0.6)' : '0 0 6px rgba(16,185,129,0.6)',
                          }} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 mb-1">
                            <span className={`text-xs font-semibold ${def ? 'text-red-400' : 'text-emerald-400'}`}>
                              {entry.label}
                            </span>
                            <span className={`px-1.5 py-px rounded text-xs font-medium border ${
                              def
                                ? 'bg-red-950/50 text-red-400 border-red-900/40'
                                : 'bg-emerald-950/50 text-emerald-400 border-emerald-900/40'
                            }`}>
                              {def ? 'HIGH' : 'LOW'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1 rounded-full overflow-hidden"
                              style={{ background: 'rgba(15,23,42,0.9)' }}>
                              <div
                                className={`h-full rounded-full ${def ? 'bg-red-500' : 'bg-emerald-500'}`}
                                style={{ width: `${entry.confidence}%` }}
                              />
                            </div>
                            <span className="text-slate-600 text-xs shrink-0"
                              style={{ fontFeatureSettings: "'tnum'", minWidth: 32 }}>
                              {entry.confidence}%
                            </span>
                          </div>
                        </div>
                        <span className="text-xs text-slate-700 shrink-0"
                          style={{ fontFeatureSettings: "'tnum'" }}>
                          {formatTime(entry.timestamp)}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
