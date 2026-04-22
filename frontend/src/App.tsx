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
      <div className="text-white font-mono text-base font-semibold leading-none">
        {t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
      </div>
      <div className="text-slate-400 text-xs mt-0.5">{formatDate(t)}</div>
    </div>
  )
}

function StatusDot({ online }: { online: boolean | null }) {
  const color =
    online === null ? 'bg-yellow-400' : online ? 'bg-emerald-400' : 'bg-red-500'
  const pulse =
    online === null ? 'animate-pulse' : online ? 'animate-pulse' : ''
  const glow =
    online ? 'shadow-[0_0_8px_2px_rgba(52,211,153,0.6)]'
    : online === false ? 'shadow-[0_0_8px_2px_rgba(248,113,113,0.6)]'
    : ''
  return (
    <div className="flex items-center gap-2">
      <span className={`relative flex h-3 w-3`}>
        <span className={`${pulse} absolute inline-flex h-full w-full rounded-full opacity-60 ${color}`} />
        <span className={`relative inline-flex h-3 w-3 rounded-full ${color} ${glow}`} />
      </span>
      <span className="text-slate-400 text-sm">
        {online === null ? 'Connecting…' : online ? 'Backend Online' : 'Backend Offline'}
      </span>
    </div>
  )
}

function StatCard({
  label, value, sub, icon, accent,
}: {
  label: string; value: string | number; sub?: string; icon: React.ReactNode; accent: string
}) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex items-center gap-4">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${accent}`}>
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-slate-400 text-xs truncate mb-0.5">{label}</div>
        <div className="text-white font-bold text-2xl leading-tight">{value}</div>
        {sub && <div className="text-slate-500 text-xs mt-0.5">{sub}</div>}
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

  // Derived stats
  const totalScans = log.length
  const defectsFound = log.filter(e => e.label === 'DEFECTIVE').length
  const defectRate = totalScans > 0 ? ((defectsFound / totalScans) * 100).toFixed(1) : '0.0'

  useEffect(() => {
    const check = async () => {
      try {
        const res = await fetch(`${API}/health`, { signal: AbortSignal.timeout(3000) })
        setOnline(res.ok)
      } catch {
        setOnline(false)
      }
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
    if (!file.type.startsWith('image/')) {
      setError('Please upload a valid image file.')
      return
    }
    setError(null)
    setLoading(true)
    setResult(null)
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
    } finally {
      setLoading(false)
    }
  }

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) runDetection(file)
    e.target.value = ''
  }

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) runDetection(file)
  }

  const isDefective = result?.label === 'DEFECTIVE'

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">

      {/* ── Header ── */}
      <header className="bg-linear-to-r from-slate-900 to-slate-950 border-b border-slate-800 px-8 py-5">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          {/* Logo + title */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-linear-to-br from-blue-500 to-blue-700 flex items-center justify-center shadow-lg shadow-blue-900/40">
              <span className="text-white font-bold text-sm tracking-tight">CV</span>
            </div>
            <div>
              <h1 className="text-white font-semibold text-sm leading-tight">CV Risk Detection System</h1>
              <p className="text-slate-500 text-xs">Supply Chain Quality Control</p>
            </div>
          </div>

          {/* Right side: status + clock */}
          <div className="flex items-center gap-6">
            <StatusDot online={online} />
            <div className="w-px h-8 bg-slate-800" />
            <ClockDisplay />
          </div>
        </div>
      </header>

      {/* ── Main two-column layout ── */}
      <main className="h-[calc(100vh-72px)] max-w-7xl w-full mx-auto px-8 py-8 flex gap-8 overflow-hidden">

        {/* ── Left column (fills remaining space) ── */}
        <div className="flex-1 min-w-0 h-full flex flex-col gap-4">

          {/* Upload zone */}
          <div className="flex flex-col flex-1 min-h-0">
            <p className="text-xs font-medium text-slate-500 uppercase tracking-widest mb-3">Image Input</p>
            <div
              onClick={() => !loading && fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={`
                relative cursor-pointer rounded-2xl border-2 border-dashed
                flex items-center justify-center overflow-hidden
                transition-all duration-300 group flex-1
                ${dragging
                  ? 'border-blue-400 bg-blue-950/25 shadow-[0_0_20px_4px_rgba(96,165,250,0.15)]'
                  : preview
                  ? 'border-slate-700 bg-slate-900'
                  : 'border-slate-700 bg-slate-900/60 hover:border-blue-500/60 hover:bg-slate-900 hover:shadow-[0_0_20px_4px_rgba(96,165,250,0.08)]'}
              `}
              style={{ minHeight: 420 }}
            >
              {preview ? (
                <img
                  src={preview}
                  alt="uploaded"
                  className="w-full h-full object-contain p-4"
                />
              ) : (
                <div className="flex flex-col items-center gap-5 py-14 px-8 select-none">
                  <div className={`w-20 h-20 rounded-2xl flex items-center justify-center transition-colors duration-300
                    ${dragging ? 'bg-blue-600/30' : 'bg-slate-800 group-hover:bg-blue-900/30'}`}>
                    <svg className={`w-10 h-10 transition-colors duration-300 ${dragging ? 'text-blue-300' : 'text-slate-500 group-hover:text-blue-400'}`}
                      fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                        d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                        d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
                    </svg>
                  </div>
                  <div className="text-center">
                    <p className={`text-base font-medium transition-colors duration-300 ${dragging ? 'text-blue-300' : 'text-slate-300 group-hover:text-slate-200'}`}>
                      Drop image here or click to browse
                    </p>
                    <p className="text-slate-600 text-sm mt-2">JPG or PNG — 224×224 and above recommended</p>
                  </div>
                </div>
              )}

              {/* Spinner overlay */}
              {loading && (
                <div className="absolute inset-0 rounded-2xl bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center gap-3">
                  <div className="w-10 h-10 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                  <p className="text-slate-400 text-sm">Analyzing image…</p>
                </div>
              )}
            </div>

            {/* Re-upload button when preview shown */}
            {preview && !loading && (
              <button
                onClick={() => fileRef.current?.click()}
                className="mt-2 text-xs text-slate-500 hover:text-blue-400 transition-colors"
              >
                + Upload a different image
              </button>
            )}

            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFileChange} />
            {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
          </div>

          {/* Detection result card */}
          {result && (
            <div className={`rounded-2xl border p-7 transition-all duration-500
              ${isDefective
                ? 'bg-linear-to-br from-red-950/60 to-slate-900 border-red-700/70 shadow-[0_0_24px_4px_rgba(220,38,38,0.12)]'
                : 'bg-linear-to-br from-emerald-950/60 to-slate-900 border-emerald-700/60 shadow-[0_0_24px_4px_rgba(16,185,129,0.10)]'}
              ${isDefective ? 'animate-[flash-border_1.5s_ease-in-out_3]' : ''}
            `}
            style={{
              animation: isDefective
                ? 'flashBorder 1.2s ease-in-out 3'
                : 'fadeIn 0.4s ease-out',
            }}>
              <div className="flex items-start justify-between mb-6">
                <div>
                  <p className="text-slate-500 text-xs uppercase tracking-widest mb-1">Detection Result</p>
                  <div className="flex items-center gap-3">
                    <span className={`text-3xl font-black tracking-tight ${isDefective ? 'text-red-400' : 'text-emerald-400'}`}>
                      {result.label}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium border
                      ${isDefective
                        ? 'bg-red-900/40 text-red-300 border-red-700/50'
                        : 'bg-emerald-900/40 text-emerald-300 border-emerald-700/50'}`}>
                      {isDefective ? 'Action Required' : 'Passed'}
                    </span>
                  </div>
                </div>
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center
                  ${isDefective ? 'bg-red-900/40' : 'bg-emerald-900/40'}`}>
                  {isDefective ? (
                    <svg className="w-6 h-6 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                    </svg>
                  ) : (
                    <svg className="w-6 h-6 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  )}
                </div>
              </div>

              {/* Confidence bar */}
              <div className="space-y-3">
                <div className="flex justify-between items-baseline">
                  <span className="text-slate-400 text-sm">Confidence</span>
                  <span className={`text-xl font-bold ${isDefective ? 'text-red-300' : 'text-emerald-300'}`}>
                    {result.confidence}%
                  </span>
                </div>
                <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-1000 ease-out
                      ${isDefective
                        ? 'bg-linear-to-r from-red-700 to-red-400'
                        : 'bg-linear-to-r from-emerald-700 to-emerald-400'}`}
                    style={{ width: `${result.confidence}%` }}
                  />
                </div>
              </div>

              <p className="text-slate-600 text-xs mt-5">
                Scanned at {formatTime(result.timestamp)}
              </p>
            </div>
          )}

          {/* Empty state */}
          {!result && !loading && (
            <div className="rounded-2xl border border-dashed border-slate-800 p-8 text-center text-slate-600 text-sm">
              Detection result will appear here after upload
            </div>
          )}
        </div>

        {/* ── Right column (fixed 320px) ── */}
        <div className="w-80 shrink-0 h-full flex flex-col gap-5">

          {/* Stats */}
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-widest mb-3">Live Statistics</p>
            <div className="grid grid-cols-2 gap-4">
              <StatCard
                label="Total Scans"
                value={totalScans}
                icon={
                  <svg className="w-5 h-5 text-blue-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
                      d="M3.75 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 013.75 9.375v-4.5zM3.75 14.625c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 01-1.125-1.125v-4.5zM13.5 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0113.5 9.375v-4.5z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
                      d="M6.75 6.75h.75v.75h-.75v-.75zM6.75 16.5h.75v.75h-.75v-.75zM16.5 6.75h.75v.75h-.75v-.75zM13.5 13.5h.75v.75h-.75v-.75zM13.5 19.5h.75v.75h-.75v-.75zM19.5 13.5h.75v.75h-.75v-.75zM19.5 19.5h.75v.75h-.75v-.75zM16.5 16.5h.75v.75h-.75v-.75z" />
                  </svg>
                }
                accent="bg-blue-900/40"
              />
              <StatCard
                label="Defects Found"
                value={defectsFound}
                icon={
                  <svg className="w-5 h-5 text-red-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
                      d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                  </svg>
                }
                accent="bg-red-900/40"
              />
              <StatCard
                label="Defect Rate"
                value={`${defectRate}%`}
                icon={
                  <svg className="w-5 h-5 text-orange-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
                      d="M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941" />
                  </svg>
                }
                accent="bg-orange-900/40"
              />
              <StatCard
                label="Model Accuracy"
                value="86.96%"
                sub="Validation"
                icon={
                  <svg className="w-5 h-5 text-emerald-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
                      d="M9 12.75L11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 010 3.86A3.745 3.745 0 0115 21c-.68 0-1.3-.198-1.84-.542a3.745 3.745 0 01-3.622 0A3.745 3.745 0 015 21a3.745 3.745 0 01-2.407-3.13 3.745 3.745 0 010-3.859A3.745 3.745 0 013 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 010-3.86A3.745 3.745 0 019 3c.68 0 1.3.198 1.84.542a3.745 3.745 0 013.622 0A3.745 3.745 0 0119 3a3.745 3.745 0 012.407 3.13 3.745 3.745 0 010 3.858A3.745 3.745 0 0121 12z" />
                  </svg>
                }
                accent="bg-emerald-900/40"
              />
            </div>
          </div>

          {/* Risk log */}
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-medium text-slate-500 uppercase tracking-widest">Risk Log</p>
              <span className="text-xs text-slate-700">{log.length} / 20</span>
            </div>
            <div className="flex-1 rounded-2xl border border-slate-800 bg-slate-900 overflow-y-auto min-h-0">
              {log.length === 0 ? (
                <div className="flex items-center justify-center h-full py-16 text-slate-700 text-sm">
                  No detections yet
                </div>
              ) : (
                log.map((entry, i) => {
                  const def = entry.label === 'DEFECTIVE'
                  return (
                    <div key={i}
                      className={`flex items-center gap-3 px-5 py-3 border-b border-slate-800/60 last:border-0 transition-colors
                        ${def ? 'hover:bg-red-950/20' : 'hover:bg-emerald-950/20'}`}>
                      <div className={`w-1.5 h-9 rounded-full shrink-0 ${def ? 'bg-red-500' : 'bg-emerald-500'}`} />
                      <div className="flex-1 min-w-0">
                        <span className={`text-sm font-semibold ${def ? 'text-red-400' : 'text-emerald-400'}`}>
                          {entry.label}
                        </span>
                        <div className="flex items-center gap-3 mt-1.5">
                          <div className="w-24 h-2 bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${def ? 'bg-red-500' : 'bg-emerald-500'}`}
                              style={{ width: `${entry.confidence}%` }}
                            />
                          </div>
                          <span className="text-slate-500 text-xs">{entry.confidence}%</span>
                        </div>
                      </div>
                      <span className="text-xs text-slate-400 shrink-0">{formatTime(entry.timestamp)}</span>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
      </main>

      <style>{`
        @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes flashBorder {
          0%, 100% { box-shadow: 0 0 24px 4px rgba(220,38,38,0.12); }
          50% { box-shadow: 0 0 32px 10px rgba(220,38,38,0.35); border-color: rgba(248,113,113,0.9); }
        }
      `}</style>
    </div>
  )
}
