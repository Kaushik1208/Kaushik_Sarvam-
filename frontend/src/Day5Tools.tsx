import { useEffect, useRef, useState } from 'react'
import { Sparkles, MessagesSquare, ClipboardList, Mic, CalendarDays, Film, X } from 'lucide-react'
import StoryStudio from './StoryStudio'
import VoiceRecorder from './VoiceRecorder'
import './Day5Tools.css'

const base = import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? 'http://127.0.0.1:8000' : '')

const day5Languages = [
  ['en-IN', 'English'], ['te-IN', 'Telugu / తెలుగు'], ['hi-IN', 'Hindi / हिन्दी'],
  ['ta-IN', 'Tamil / தமிழ்'], ['kn-IN', 'Kannada / ಕನ್ನಡ'], ['ml-IN', 'Malayalam / മലയാളം'],
  ['mr-IN', 'Marathi / मराठी'], ['bn-IN', 'Bengali / বাংলা'], ['gu-IN', 'Gujarati / ગુજરાતી'],
  ['pa-IN', 'Punjabi / ਪੰਜਾਬੀ'], ['od-IN', 'Odia / ଓଡ଼ିଆ'],
]

export type Day5Tool = 'replies' | 'summary' | 'coach' | 'reunion' | 'studio'
type CoachConfig = {
  agent_url: string | null
  configured: boolean
  practice_prompt: string
  manual: boolean
}
type CoachResult = {
  prompt: string
  agent_url: string | null
  configured: boolean
  manual: boolean
}
type ReunionResult = { brief: string, cowork_url: string, manual: boolean }
type RepliesResult = { replies: string[], context_count: number }
type SummaryResult = {
  summary: string, topics: string[], follow_ups: string[], context_count: number
}

async function requestResponse(path: string, body?: unknown): Promise<Response> {
  let token = ''
  try { token = JSON.parse(sessionStorage.rr || '{}').token || '' } catch { /* signed out */ }
  const response = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'X-Session': token, ...(body === undefined || body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    cache: 'no-store',
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(typeof data.detail === 'string' ? data.detail : 'Request failed. Please try again.')
  }
  return response
}
async function request<T>(path: string, body?: unknown): Promise<T> {
  return (await requestResponse(path, body)).json() as Promise<T>
}

function OutputLanguage({ language, onChange, disabled }: {
  language: string, onChange: (l: string) => void, disabled?: boolean
}) {
  return <label className="day5-label">Output language
    <select value={language} disabled={disabled} onChange={e => onChange(e.target.value)}>
      {day5Languages.map(([code, title]) => <option key={code} value={code}>{title}</option>)}
    </select>
  </label>
}

function Consent({ checked, onChange, children, disabled }: {
  checked: boolean, onChange: (checked: boolean) => void, children: string, disabled?: boolean
}) {
  return <label className="day5-consent">
    <input type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />
    <span>{children}</span>
  </label>
}

function ErrorMessage({ error }: { error: string }) {
  return error ? <p className="day5-error" role="alert">{error}</p> : null
}

function CopyableText({ value, onChange, label, rows = 7 }: {
  value: string, onChange: (value: string) => void, label: string, rows?: number
}) {
  const area = useRef<HTMLTextAreaElement>(null)
  const [status, setStatus] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setStatus('Copied. Review before sharing.')
    } catch {
      area.current?.focus()
      area.current?.select()
      setStatus('Text selected. Press Ctrl+C or Command+C to copy.')
    }
  }
  return <div>
    <label className="day5-label">{label}
      <textarea ref={area} rows={rows} value={value} onChange={e => { onChange(e.target.value); setStatus('') }} />
    </label>
    <button type="button" className="day5-button" onClick={copy} disabled={!value.trim()}>Copy text</button>
    <span className="day5-copy-status" role="status">{status}</span>
  </div>
}

function ChatIntelligence({ to, chatName, tool, initialLanguage, onDraft }: {
  to: number, chatName: string, tool: 'replies' | 'summary', initialLanguage: string,
  onDraft: (text: string, language: string) => void,
}) {
  const [language, setLanguage] = useState(initialLanguage)
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [replies, setReplies] = useState<RepliesResult | null>(null)
  const [summary, setSummary] = useState<SummaryResult | null>(null)
  const [resultLanguage, setResultLanguage] = useState(language)
  async function generate() {
    if (!consent || busy) return
    setBusy(true)
    setError('')
    setReplies(null)
    setSummary(null)
    try {
      const body = { consent: true, language }
      if (tool === 'replies') {
        const data = await request<RepliesResult>(`/day5/chat/${to}/replies`, body)
        setReplies(data)
      } else {
        const data = await request<SummaryResult>(`/day5/chat/${to}/summary`, body)
        setSummary(data)
      }
      setResultLanguage(language)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
      setConsent(false)
    }
  }
  return <section className="day5-section" aria-busy={busy}>
    <h3>{tool === 'replies' ? 'Personalized smart replies' : 'Conversation summary'}</h3>
    <p className="day5-kicker">Sarvam 105B via Token Factory</p>
    <p>{tool === 'replies'
      ? 'Get thoughtful replies based on recent text messages in this conversation. Choose one to put in your draft, then edit and send it yourself.'
      : 'Catch up on recent text messages, key topics, and possible questions to ask next. The result is for your review only.'}</p>
    <p className="day5-context"><strong>Selected chat:</strong> {chatName}. Only the latest 14 text messages (up to 4,200 characters) are used; other chats and media attachments are excluded.</p>
    <OutputLanguage language={language} onChange={setLanguage} disabled={busy} />
    <Consent checked={consent} onChange={setConsent} disabled={busy}>
      I have permission to send recent text from this selected conversation to Sarvam for this request.
    </Consent>
    <button type="button" className="day5-button day5-primary" onClick={generate} disabled={!consent || busy}>
      {busy ? 'Working…' : tool === 'replies' ? 'Suggest replies' : 'Summarize conversation'}
    </button>
    <div className="day5-results" aria-live="polite">
      {busy && <p role="status">Generating with Sarvam. This may take a moment.</p>}
      <ErrorMessage error={error} />
      {replies && <>
        <p className="day5-kicker">Review suggestions · {replies.context_count} recent text messages</p>
        {!replies.replies.length && <p>No reply suggestions returned. Try a conversation with recent text messages.</p>}
        {replies.replies.map((reply, index) => <div key={index} className="day5-result-card">
          <p>{reply}</p><button type="button" className="day5-button" onClick={() => onDraft(reply, resultLanguage)}>Use as draft</button>
        </div>)}
      </>}
      {summary && <div className="day5-result-card">
        <p className="day5-kicker">Review summary · {summary.context_count} recent text messages</p>
        <p>{summary.summary}</p>
        {summary.topics.length > 0 && <><h4>Key topics</h4><ul>{summary.topics.map((topic, i) => <li key={i}>{topic}</li>)}</ul></>}
        {summary.follow_ups.length > 0 && <><h4>Possible follow-ups</h4><ul>{summary.follow_ups.map((follow, i) => <li key={i}>{follow}</li>)}</ul></>}
        <small>AI summaries can miss details or be inaccurate. Check against the original messages.</small>
      </div>}
    </div>
  </section>
}

function VoiceCoach({ initialLanguage }: { initialLanguage: string }) {
  const [language, setLanguage] = useState(initialLanguage)
  const [scenario, setScenario] = useState('')
  const [result, setResult] = useState('')
  const [consent, setConsent] = useState(false)
  const [config, setConfig] = useState<CoachConfig | null>(null)
  const [busy, setBusy] = useState(false)
  const [configLoading, setConfigLoading] = useState(true)
  const [rehearsalReply, setRehearsalReply] = useState('')
  const [rehearsalConsent, setRehearsalConsent] = useState(false)
  const [rehearsalBusy, setRehearsalBusy] = useState(false)
  const [rehearsalError, setRehearsalError] = useState('')
  const [rehearsal, setRehearsal] = useState<{coach_reply: string, tip: string, question: string} | null>(null)
  const [rehearsalLanguage, setRehearsalLanguage] = useState(language)
  const [practiceFile, setPracticeFile] = useState<File | null>(null)
  const [recordingConsent, setRecordingConsent] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [recordingError, setRecordingError] = useState('')
  const [recordingNotice, setRecordingNotice] = useState('')
  const [playbackConsent, setPlaybackConsent] = useState(false)
  const [playbackBusy, setPlaybackBusy] = useState(false)
  const [playbackError, setPlaybackError] = useState('')
  const [coachAudio, setCoachAudio] = useState<Blob | null>(null)
  const audioRef = useRef<HTMLAudioElement>(null)
  const operationBusy = busy || rehearsalBusy || transcribing || playbackBusy
  useEffect(() => {
    if (!coachAudio || !audioRef.current) return
    const el = audioRef.current
    const url = URL.createObjectURL(coachAudio)
    el.src = url
    return () => { el.pause(); el.removeAttribute('src'); URL.revokeObjectURL(url) }
  }, [coachAudio])
  const [error, setError] = useState('')
  const [configError, setConfigError] = useState('')
  useEffect(() => {
    let active = true
    request<CoachConfig>('/day5/coach').then(data => {
      if (active) setConfig(data)
    }).catch(err => {
      if (active) setConfigError(err instanceof Error ? err.message : String(err))
    }).finally(() => { if (active) setConfigLoading(false) })
    return () => { active = false }
  }, [])
  async function generate() {
    if (!consent || !scenario.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      const data = await request<CoachResult>('/day5/coach', { consent: true, language, scenario: scenario.trim() })
      setResult(data.prompt)
      setConfig(previous => ({
        agent_url: data.agent_url, configured: data.configured, manual: data.manual,
        practice_prompt: previous?.practice_prompt || '',
      }))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
      setConsent(false)
    }
  }
  async function rehearse() {
    if (rehearsalBusy || !rehearsalConsent || !scenario.trim() || !rehearsalReply.trim()) return
    setRehearsalBusy(true)
    setRehearsalError('')
    setCoachAudio(null)
    setPlaybackConsent(false)
    setPlaybackError('')
    try {
      const data = await request<{coach_reply: string, tip: string, question: string}>('/day5/coach/practice', {
        consent: true, language, scenario: scenario.trim(), reply: rehearsalReply.trim(),
      })
      setRehearsal(data)
      setRehearsalLanguage(language)
    } catch (err) {
      setRehearsalError(err instanceof Error ? err.message : String(err))
    } finally {
      setRehearsalBusy(false)
      setRehearsalConsent(false)
    }
  }
  function setRecording(file: File | null) {
    setPracticeFile(file)
    setRecordingConsent(false)
    setRecordingError('')
    setRecordingNotice('')
  }
  async function transcribePractice() {
    if (!practiceFile || !recordingConsent || operationBusy) return
    if (practiceFile.size > 3_000_000) { setRecordingError('Use a recording smaller than 3 MB.'); return }
    if (rehearsalReply.trim() && !window.confirm('Replace your typed practice message with the reviewed transcript?')) return
    setTranscribing(true)
    setRecordingError('')
    setRecordingNotice('')
    try {
      const form = new FormData()
      form.append('file', practiceFile)
      form.append('language', language)
      const data = await request<{transcript:string}>('/voice/transcribe', form)
      if (!data.transcript?.trim()) throw new Error('No speech detected. Please record again.')
      setRehearsalReply(data.transcript.slice(0, 600))
      setRehearsalConsent(false)
      setRecordingNotice('Transcript is in the practice field. Review and correct it before requesting coaching feedback.')
    } catch (err) {
      setRecordingError(err instanceof Error ? err.message : String(err))
    } finally {
      setTranscribing(false)
      setRecordingConsent(false)
    }
  }
  async function generatePlayback() {
    if (!rehearsal || !playbackConsent || operationBusy) return
    setPlaybackBusy(true)
    setPlaybackError('')
    setCoachAudio(null)
    try {
      const response = await requestResponse('/voice/speak', {
        text: rehearsal.coach_reply, language: rehearsalLanguage, speaker: 'priya',
      })
      setCoachAudio(await response.blob())
    } catch (err) {
      setPlaybackError(err instanceof Error ? err.message : String(err))
    } finally {
      setPlaybackBusy(false)
      setPlaybackConsent(false)
    }
  }
  const agentUrl = config?.configured && config.agent_url?.startsWith('https://') ? config.agent_url : null
  return <section className="day5-section" aria-busy={operationBusy}>
    <h3>Multilingual conversation coach</h3>
    <p>Prepare a conversation in your preferred language, then practice with a configured Sarvam Voice Agent if available.</p>
    <div className="day5-result-card">
      <h4>Sarvam Voice Agents</h4>
      {configLoading ? <p role="status">Checking agent availability…</p> : agentUrl
        ? <><p>Agent link configured. Open the hosted agent separately. It does not receive your chat automatically.</p><a className="day5-link" href={agentUrl} target="_blank" rel="noopener noreferrer">Open family voice coach ↗</a></>
        : <><p><strong>Agent not connected.</strong> A deployed Voice Agent and account access are required for live voice practice.</p><p>Text-based preparation below works independently with Sarvam 105B; it is not a live Voice Agent session.</p></>}
      <ErrorMessage error={configError} />
      {config?.practice_prompt && <p>{config.practice_prompt}</p>}
    </div>
    <label className="day5-label">What would you like to practice?
      <textarea rows={3} maxLength={500} value={scenario} disabled={operationBusy} onChange={e => {setScenario(e.target.value); setRehearsal(null); setCoachAudio(null); setPlaybackConsent(false)}}
        placeholder="Example: Ask a grandparent about their childhood in Telugu. Use fictional details." />
    </label>
    <OutputLanguage language={language} onChange={setLanguage} disabled={operationBusy} />
    <Consent checked={consent} onChange={setConsent} disabled={operationBusy}>
      I have permission to send this practice scenario to Sarvam 105B.
    </Consent>
    <button type="button" className="day5-button day5-primary" disabled={operationBusy || !consent || !scenario.trim()} onClick={generate}>
      {busy ? 'Preparing…' : 'Prepare practice prompt'}
    </button>
    <div aria-live="polite" className="day5-results">
      <ErrorMessage error={error} />
      {result && <CopyableText value={result} onChange={setResult} label="Review and edit the practice prompt" />}
    </div>
    <div className="day5-rehearsal">
      <h4>Practice with text or voice</h4>
      <p>Saaras transcription, Sarvam 105B coaching and Bulbul playback can help you rehearse a family conversation. This is a reviewable rehearsal, not a live Voice Agent call.</p>
      <details className="day5-recording">
        <summary>Optional: Record your practice message (Saaras)</summary>
        <p>Record a short voice message in the selected language, preview it here, then choose whether to transcribe it. Only use fictional or permissioned details.</p>
        <VoiceRecorder file={practiceFile} disabled={operationBusy} onRecording={setRecording} />
        <Consent checked={recordingConsent} onChange={setRecordingConsent} disabled={operationBusy || !practiceFile}>
          I have permission to send this recording to Sarvam Saaras for transcription.
        </Consent>
        <button type="button" className="day5-button" disabled={operationBusy || !recordingConsent || !practiceFile} onClick={transcribePractice}>{transcribing ? 'Transcribing…' : 'Transcribe practice recording'}</button>
        <ErrorMessage error={recordingError} />
        {recordingNotice && <p role="status">{recordingNotice}</p>}
      </details>
      <label className="day5-label">Your practice message
        <textarea rows={3} maxLength={600} disabled={operationBusy} value={rehearsalReply} onChange={e => setRehearsalReply(e.target.value)} placeholder="Type your practice reply" />
      </label>
      <Consent checked={rehearsalConsent} onChange={setRehearsalConsent} disabled={operationBusy}>
        I have permission to send my scenario and practice reply to Sarvam 105B.
      </Consent>
      <button type="button" className="day5-button day5-primary" disabled={operationBusy || !rehearsalConsent || !scenario.trim() || !rehearsalReply.trim()} onClick={rehearse}>{rehearsalBusy ? 'Thinking…' : 'Get coaching feedback'}</button>
      <div className="day5-results" aria-live="polite">
        <ErrorMessage error={rehearsalError} />
        {rehearsal && <div className="day5-result-card">
          <h4>Practice response</h4><p>{rehearsal.coach_reply}</p>
          <h4>Friendly tip</h4><p>{rehearsal.tip}</p>
          <h4>Try asking next</h4><p>{rehearsal.question}</p>
          <Consent checked={playbackConsent} onChange={setPlaybackConsent} disabled={operationBusy}>
            I have permission to send the generated practice response to Sarvam Bulbul for spoken playback.
          </Consent>
          <button type="button" className="day5-button" disabled={operationBusy || !playbackConsent} onClick={generatePlayback}>{playbackBusy ? 'Generating audio…' : 'Generate Bulbul playback'}</button>
          {coachAudio && <audio ref={audioRef} aria-label="Review generated practice response audio" controls preload="none" />}
          <ErrorMessage error={playbackError} />
        </div>}
      </div>
    </div>
  </section>
}

export function ReunionPlanner({ initialLanguage = 'en-IN', memoryId }: {
  initialLanguage?: string, memoryId?: number
}) {
  const [language, setLanguage] = useState(initialLanguage)
  const [occasion, setOccasion] = useState('')
  const [participants, setParticipants] = useState('')
  const [preferences, setPreferences] = useState('')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [brief, setBrief] = useState('')
  function manualBrief() {
    const text = [
      'Plan a warm, inclusive family reunion. Do not assume dates, budgets or personal details.',
      'Occasion: ' + occasion.trim(),
      'Participants: ' + (participants.trim() || 'Not specified'),
      'Preferences: ' + (preferences.trim() || 'Not specified'),
      'Include a suggested agenda, preparation checklist, activity ideas, conversation prompts and questions to clarify before booking anything.',
      'Use this language for the plan: ' + (day5Languages.find(([code]) => code === language)?.[1] || language),
      memoryId !== undefined ? 'This plan relates to a saved family memory. Ask me about the memory if useful.' : ''
    ].filter(Boolean).join('\n')
    setError('')
    setBrief(text)
    setConsent(false)
  }
  async function generate() {
    if (busy || !consent || !occasion.trim()) return
    setBusy(true)
    setError('')
    try {
      const result = await request<ReunionResult>('/day5/reunion', {
        consent: true, language, occasion: occasion.trim(),
        participants: participants.trim(), preferences: preferences.trim(),
        ...(memoryId !== undefined ? {memory_id: memoryId} : {})
      })
      setBrief(result.brief)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setConsent(false)
      setBusy(false)
    }
  }
  return <section className="day5-section" aria-busy={busy}>
    <h3>Family reunion planner</h3>
    <p className="day5-kicker">105B brief generator · Indus Cowork manual handoff</p>
    <p>Prepare a plan, review or redact the editable brief, and paste it into the signed-in Indus Cowork workspace. No task or booking is created automatically.</p>
    <label className="day5-label">Occasion
      <input maxLength={160} value={occasion} disabled={busy} onChange={e => setOccasion(e.target.value)} placeholder="Sankranti reunion" />
    </label>
    <label className="day5-label">Participants (optional)
      <input maxLength={300} value={participants} disabled={busy} onChange={e => setParticipants(e.target.value)} placeholder="Six family members, including grandparents" />
    </label>
    <label className="day5-label">Preferences, activities or accessibility needs (optional)
      <textarea maxLength={500} rows={3} value={preferences} disabled={busy} onChange={e => setPreferences(e.target.value)} placeholder="Low-cost indoor activities; space to share family stories" />
    </label>
    <OutputLanguage language={language} onChange={setLanguage} disabled={busy}/>
    <Consent checked={consent} onChange={setConsent} disabled={busy}>
      {memoryId !== undefined
        ? 'I have permission to send these planning details and the selected memory to Sarvam 105B.'
        : 'I have permission to send these planning details to Sarvam 105B.'}
    </Consent>
    <div className="day5-actions">
      <button type="button" className="day5-button day5-primary" disabled={!consent || busy || !occasion.trim()} onClick={generate}>{busy ? 'Preparing…' : 'Generate AI planning brief'}</button>
      <button type="button" className="day5-button" disabled={!occasion.trim() || busy} onClick={manualBrief}>Make a brief without AI</button>
    </div>
    <div aria-live="polite" className="day5-results">
      <ErrorMessage error={error} />
      {brief && <>
        <CopyableText value={brief} onChange={setBrief} label="Review, redact and edit before copying" />
        <p>Paste the reviewed brief into Cowork manually. This app does not submit it to Indus.</p>
        <a className="day5-link" href="https://indus.sarvam.ai/" target="_blank" rel="noopener noreferrer">Open Indus Cowork ↗</a>
      </>}
    </div>
  </section>
}

const tools = [
  { id: 'replies' as const, title: 'Smart replies', icon: MessagesSquare },
  { id: 'summary' as const, title: 'Summary', icon: ClipboardList },
  { id: 'coach' as const, title: 'Voice coach', icon: Mic },
  { id: 'reunion' as const, title: 'Reunion plan', icon: CalendarDays },
  { id: 'studio' as const, title: 'Story Studio', icon: Film },
]

export default function Day5Tools({ to, chatName, readLanguage, writeLanguage, initialTool, onClose, onDraft }: {
  to: number, chatName: string, readLanguage: string, writeLanguage: string,
  initialTool: Day5Tool, onClose: () => void, onDraft: (text: string, language: string) => boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [tool, setTool] = useState(initialTool)
  useEffect(() => {
    const el = dialog.current
    el?.showModal()
    return () => { el?.close() }
  }, [])
  return <dialog ref={dialog} className="day5-dialog" aria-labelledby="day5-title"
    onCancel={e => { e.preventDefault(); onClose() }}>
    <div className="day5-dialog-inner">
      <header className="day5-header">
        <div><span className="day5-kicker"><Sparkles size={15} aria-hidden="true" /> FAMILY AI TOOLS</span>
          <h2 id="day5-title">Make this conversation meaningful</h2>
          <p>{chatName}</p>
        </div>
        <button type="button" className="day5-close" onClick={onClose} aria-label="Close family AI tools"><X aria-hidden="true" /></button>
      </header>
      <nav aria-label="Family AI features" className="day5-navigation">
        {tools.map(({ id, title, icon: Icon }) => <button key={id} type="button" className="day5-nav-button"
          aria-pressed={tool === id} onClick={() => setTool(id)}><Icon size={18} aria-hidden="true"/>{title}</button>)}
      </nav>
      <div className="day5-content" key={tool}>
        {(tool === 'replies' || tool === 'summary') && <ChatIntelligence to={to} chatName={chatName} tool={tool}
          initialLanguage={tool === 'replies' ? writeLanguage : readLanguage}
          onDraft={(text, lang) => { if (onDraft(text, lang)) onClose() }} />}
        {tool === 'coach' && <VoiceCoach initialLanguage={writeLanguage} />}
        {tool === 'reunion' && <ReunionPlanner initialLanguage={readLanguage} />}
        {tool === 'studio' && <StoryStudio />}
      </div>
      <footer className="day5-footer">Use fictional or permissioned details only. AI output always needs your review.</footer>
    </div>
  </dialog>
}
