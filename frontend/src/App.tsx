
import { useEffect, useState } from 'react'
import VoiceRecorder from './VoiceRecorder'
import CallReminders from './CallReminders'
import { ReunionPlanner } from './Day5Tools'
import './App.css'

const API = import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? 'http://127.0.0.1:8000' : '')

const languages = [
  ['English', 'en-IN'],
  ['Telugu', 'te-IN'],
  ['Hindi', 'hi-IN'],
  ['Tamil', 'ta-IN'],
  ['Kannada', 'kn-IN'],
  ['Malayalam', 'ml-IN'],
  ['Marathi', 'mr-IN'],
  ['Bengali', 'bn-IN'],
  ['Gujarati', 'gu-IN'],
  ['Punjabi', 'pa-IN'],
  ['Odia', 'od-IN']
]

type MemberDetails = {
  name: string
  relationship: string
  language: string
  interests: string
  last_call: string
}

type Member = MemberDetails & {
  id: number
}

type Memory = {
  id: number
  story: string
  created_at: string
}

const emptyMember: MemberDetails = {
  name: '',
  relationship: '',
  language: 'Telugu',
  interests: '',
  last_call: 'Unknown'
}

function sessionHeaders(): Record<string, string> {
  try {
    const token = JSON.parse(sessionStorage.rr || '{}').token
    return token ? {'X-Session': token} : {}
  } catch { return {} }
}

async function api<T>(
  path: string,
  method = 'GET',
  body?: unknown
): Promise<T> {

  const response = await fetch(API + path, {
    method,
    headers: { ...sessionHeaders(), ...(body instanceof FormData
      ? {}
      : { 'Content-Type': 'application/json' }) },

    body: body === undefined
      ? undefined
      : body instanceof FormData
        ? body
        : JSON.stringify(body)
  })

  const data = await response.json()

  if (!response.ok) {
    throw new Error(
      typeof data.detail === 'string'
        ? data.detail
        : 'Request failed'
    )
  }

  return data as T
}

function App({initialTab='Family Circle'}:{initialTab?:string}) {

  const [large, setLarge] = useState(false)
  const [card,setCard] = useState<{id:number,questions:{question:string,review:string}[],context_count:number}|null>(null)
  const [raw,setRaw] = useState('')
  const [phone,setPhone] = useState('')
  const [note,setNote] = useState('')
  const [agent,setAgent] = useState<string|null>(null)
  useEffect(()=>{
    let active=true
    api<{agent_url:string|null,configured:boolean}>('/day5/coach').then(info=>{if(active && info.configured && info.agent_url?.startsWith('https://')) setAgent(info.agent_url)}).catch(()=>{})
    return ()=>{active=false}
  },[])
  const sample = 'At Sankranti, Ammamma taught me to make ariselu. We used a brass cup to measure the rice.'
  function follow(id:number) {
    if (!window.confirm('Send this memory, up to three recent memories of the same relative, and their relationship/interests to Sarvam 105B for follow-up questions and Prism review? Confirm you have permission to share these stories.')) return
    setCard(null)
    run(async()=>{
      const language=languages.find(([name])=>name===selected?.language)?.[1] || 'en-IN'
      const result=await api<{questions:{question:string,review:string}[],context_count:number}>('/day5/memory/'+id+'/follow-ups','POST',{consent:true,language})
      setCard({...result,id})
    })
  }
  function demo(){
    run(async()=>{
      const {id}=await api<{id:number}>('/family/members','POST',{name:'Ammamma',relationship:'Grandmother',language:'Telugu',interests:'Recipes and festivals',last_call:new Date(Date.now()-9*86400000).toISOString()})
      await api('/family/members/'+id+'/memories','POST',{story:sample})
      await refreshMembers()
      selectMember(id)
      setTab('Memory Vault')
    })
  }
  function dictate(){
    if(!file || !voiceConsent) return
    const data=new FormData()
    data.append('file',file)
    data.append('language',source)
    run(async()=>{
      const r=await api<{text:string,transcript:string,degraded?:string}>('/stories/dictate','POST',data)
      setRaw(r.transcript)
      setTranscript(r.text || r.transcript)
      setTranslation('')
      setAudioUrl('')
      if(r.degraded) setError('Only the raw transcript was available. Review it before sharing.')
    })
  }
  // Navigation
  const [tab, setTab] = useState(initialTab)

  // Family profiles
  const [members, setMembers] = useState<Member[]>([])

  const [selectedId, setSelectedId] =
    useState<number | null>(null)

  const [form, setForm] = useState(emptyMember)

  const [editId, setEditId] =
    useState<number | null>(null)

  // Family memories
  const [memories, setMemories] = useState<Memory[]>([])
  const [story, setStory] = useState('')
  const [consent, setConsent] = useState(false)

  // AI conversation intelligence
  const [suggestions, setSuggestions] = useState('')
  const [suggestionAudio, setSuggestionAudio] = useState('')
  const [memoriesUsed, setMemoriesUsed] = useState(0)

  // Voice bridge
  const [file, setFile] = useState<File | null>(null)
  const [voiceConsent, setVoiceConsent] = useState(false)

  const [source, setSource] = useState('te-IN')
  const [target, setTarget] = useState('en-IN')

  const [transcript, setTranscript] = useState('')
  const [translation, setTranslation] = useState('')
  const [audioUrl, setAudioUrl] = useState('')

  // Application status
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const selected = members.find(
    member => member.id === selectedId
  )

  // Refresh family members
  async function refreshMembers() {

    const list = await api<Member[]>('/family/members')

    setMembers(list)

    setSelectedId(current =>
      list.some(member => member.id === current)
        ? current
        : list[0]?.id ?? null
    )
  }

  // Initial family member loading
  useEffect(() => {

    api<Member[]>('/family/members')
      .then(list => {
        setMembers(list)
        setSelectedId(list[0]?.id ?? null)
      })
      .catch(err => setError(err.message))

  }, [])

  // Load memories
  useEffect(() => {

    if (selectedId === null) return

    let active = true

    api<Memory[]>(
      `/family/members/${selectedId}/memories`
    )
      .then(list => {
        if (active) setMemories(list)
      })
      .catch(err => {
        if (active) setError(err.message)
      })

    return () => {
      active = false
    }

  }, [selectedId])

  // Voice bridge audio cleanup
  useEffect(() => {

    return () => {
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl)
      }
    }

  }, [audioUrl])

  // Conversation suggestion audio cleanup
  useEffect(() => {

    return () => {
      if (suggestionAudio) {
        URL.revokeObjectURL(suggestionAudio)
      }
    }

  }, [suggestionAudio])

  // Async request handler
  async function run(action: () => Promise<void>) {

    setBusy(true)
    setError('')

    try {
      await action()
    } catch (err) {

      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong'
      )

    } finally {
      setBusy(false)
    }
  }

  // Select family member
  function selectMember(id: number) {

    if (selectedId === id) return
    setCard(null)
    setPhone('')
    setNote('')

    setSelectedId(id)
    setSuggestions('')
    setSuggestionAudio('')
    setMemories([])
    setMemoriesUsed(0)
    setStory('')
    setConsent(false)
  }

  // Add or edit family member
  function saveMember() {

    run(async () => {

      await api(
        editId
          ? `/family/members/${editId}`
          : '/family/members',

        editId ? 'PUT' : 'POST',

        form
      )

      setForm(emptyMember)
      setEditId(null)
      setSuggestions('')
      setSuggestionAudio('')
      setMemoriesUsed(0)

      await refreshMembers()
    })
  }

  // Sarvam 105B: Generate conversation suggestions
  function generate() {

    if (!selected) return
    if (!window.confirm('Send the selected family profile and relevant memories to Sarvam for conversation suggestions? Confirm you have permission to share them.')) return

    setSuggestionAudio('')

    run(async () => {

      const data = await api<{
        suggestions: string
        memories_used: number
      }>(
        `/family/members/${selected.id}/suggestions`,
        'POST'
      )

      setSuggestions(data.suggestions)
      setMemoriesUsed(data.memories_used)
    })
  }

  // NEW: Bulbul voice-enabled conversation suggestions
  function speakSuggestions() {

    if (!selected || !suggestions.trim()) return

    run(async () => {

      const language = languages.find(
        ([name]) => name === selected.language
      )?.[1] || 'en-IN'

      if (suggestions.length > 2500) {
        throw new Error(
          'Conversation text is too long for audio generation.'
        )
      }

      const response = await fetch(
        API + '/voice/speak',
        {
          method: 'POST',

          headers: {
            ...sessionHeaders(),
            'Content-Type': 'application/json'
          },

          body: JSON.stringify({
            text: suggestions,
            language,
            speaker: 'priya'
          })
        }
      )

      if (!response.ok) {
        throw new Error(
          'Unable to generate conversation audio'
        )
      }

      const blob = await response.blob()

      setSuggestionAudio(
        URL.createObjectURL(blob)
      )
    })
  }

  // Save family memory
  function saveMemory() {

    if (!selected || !consent || !story.trim()) return

    run(async () => {

      await api(
        `/family/members/${selected.id}/memories`,
        'POST',
        { story }
      )

      setStory('')
      setConsent(false)

      const list = await api<Memory[]>(
        `/family/members/${selected.id}/memories`
      )

      setMemories(list)
    })
  }

  // Handle microphone recording and uploaded files
  function handleVoiceFile(recordedFile: File | null) {

    setRaw('')
    setFile(recordedFile)
    setVoiceConsent(false)
    setTranscript('')
    setTranslation('')
    setAudioUrl('')
    setError('')
  }

  // Saaras: Speech to Text
  function transcribe() {

    if (!file || !voiceConsent) return

    run(async () => {

      const body = new FormData()

      body.append('file', file)
      body.append('language', source)

      const result = await api<{
        transcript: string
      }>(
        '/voice/transcribe',
        'POST',
        body
      )

      if (!result.transcript?.trim()) {
        throw new Error(
          'No speech detected. Please record again.'
        )
      }

      setRaw('')
      setTranscript(result.transcript)
      setTranslation('')
      setAudioUrl('')
    })
  }

  // Mayura: Translation
  function translate() {

    if (!transcript.trim()) return

    run(async () => {

      if (source === target) {
        setTranslation(transcript)
        setAudioUrl('')
        return
      }

      if (transcript.length > 1000) {
        throw new Error(
          'Please shorten the transcript to 1000 characters.'
        )
      }

      const result = await api<{
        translated_text: string
      }>(
        '/voice/translate',
        'POST',
        {
          text: transcript,
          source_language: source,
          target_language: target
        }
      )

      setTranslation(result.translated_text)
      setAudioUrl('')
    })
  }

  // Bulbul: Text to Speech
  function speak() {

    if (!translation.trim()) return

    run(async () => {

      const response = await fetch(
        API + '/voice/speak',
        {
          method: 'POST',

          headers: {
            ...sessionHeaders(),
            'Content-Type': 'application/json'
          },

          body: JSON.stringify({
            text: translation,
            language: target,
            speaker: 'priya'
          })
        }
      )

      if (!response.ok) {
        throw new Error('Audio generation failed')
      }

      const blob = await response.blob()

      setAudioUrl(
        URL.createObjectURL(blob)
      )
    })
  }

  // NEW: WhatsApp message sharing
  function shareOnWhatsApp() {

    if (!translation.trim()) return

    const message = encodeURIComponent(translation)

    window.open(
      `https://wa.me/?text=${message}`,
      '_blank',
      'noopener,noreferrer'
    )
  }

  return (

    <div className={large?'app large':'app'}>

      {/* SIDEBAR */}

      <aside className="sidebar">

        <h1>Roots &amp; Rings</h1>

        <p>Closer to your roots.</p>

        <nav>

          {[
            'Family Circle',
            'Memory Vault',
            'Voice Bridge'
          ].map(item => (

            <button
              key={item}
              className={tab === item ? 'active' : ''}
              disabled={busy}
              onClick={() => {
                setTab(item)
                setError('')
              }}
            >
              {item}
            </button>

          ))}

        </nav>

        <button onClick={()=>setLarge(!large)}>{large?'Standard text':'Aa  Large text'}</button>
        {agent?.startsWith('https://') && <p><a href={agent} target="_blank" rel="noopener noreferrer">Open configured voice agent ↗</a></p>}
        <small>Powered by Sarvam AI</small>

      </aside>

      {/* MAIN CONTENT */}

      <main>

        <header>

          <h2>{tab}</h2>

          <p>
            {tab==='Family Circle'?'Pick up where you left off.':tab==='Memory Vault'?'Keep the original words. Find your next question.':'Speak in one language. Listen in another.'}
          </p>

        </header>

        {busy && (
          <div className="notice" role="status">
            Processing your request...
          </div>
        )}

        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}

        {tab==='Family Circle' && <section className="hero">
          <small>THE NEXT CALL</small>
          <h3>{selected ? 'Call '+selected.name : 'Start with a story.'}</h3>
          {selected ? <>
            <p>{memories[0]?.story.slice(0,220) || 'Ask about a small detail they remember from home.'}</p>
            <div className="actions"><button disabled={busy} onClick={()=>setTab('Memory Vault')}>Continue the story →</button>
            <button onClick={()=>setTab('Voice Bridge')} disabled={busy}>Record a reply</button></div>
            <details><summary>Open phone dialer</summary>
              <label>Number for this call only<input type="tel" value={phone} onChange={e=>setPhone(e.target.value)}/></label>
              {/^[+]?\d{7,15}$/.test(phone.replace(/ /g,'')) && <a href={'tel:'+phone.replace(/ /g,'')}>Dial {selected.name}</a>}
            </details>
          </> : <><p>Try a fictional family story about a brass cup and a Sankranti recipe, or add someone below.</p>
          <button onClick={demo} disabled={busy}>Try Ammamma’s story →</button></>}
        </section>}
        {/* FAMILY MEMBER SELECTION */}

        {tab !== 'Voice Bridge' && (

          <section className="panel">

            <h3>Your family</h3>

            <div className="family-grid">

              {members.map(member => (

                <button
                  key={member.id}
                  disabled={busy}

                  className={
                    selectedId === member.id
                      ? 'member selected'
                      : 'member'
                  }

                  onClick={() => selectMember(member.id)}
                >

                  <span className="avatar">
                    {member.name.charAt(0).toUpperCase()}
                  </span>

                  <strong>{member.name}</strong>

                  <small>{member.relationship}</small>

                  <small>{member.language}</small>

                </button>

              ))}

            </div>

            {!members.length && (
              <p>Add your first family member.</p>
            )}

          </section>

        )}

        {/* FAMILY CIRCLE */}

        {tab === 'Family Circle' && (

          <>

            {/* SMART CALL REMINDERS */}

            <CallReminders
              members={members}
              onSelect={id => {
                if (!busy) selectMember(id)
              }}
            />

            {/* ADD OR EDIT FAMILY PROFILES */}

            <details className="panel" key={editId ?? 'new'} open={!!editId || members.length===0}>
              <summary>{editId?'Edit family profile':'+ Add a family member'}</summary>
              <h3>
                {editId
                  ? 'Edit profile'
                  : 'Add family member'}
              </h3>

              <form onSubmit={e => {
                e.preventDefault()
                saveMember()
              }}>

                <div className="form-grid">

                  <label>

                    Name

                    <input
                      required
                      value={form.name}
                      onChange={e => setForm({
                        ...form,
                        name: e.target.value
                      })}
                    />

                  </label>

                  <label>

                    Relationship

                    <input
                      required
                      value={form.relationship}
                      placeholder="Grandmother"
                      onChange={e => setForm({
                        ...form,
                        relationship: e.target.value
                      })}
                    />

                  </label>

                  <label>

                    Preferred language

                    <select
                      value={form.language}
                      onChange={e => setForm({
                        ...form,
                        language: e.target.value
                      })}
                    >

                      {languages.map(([name]) => (
                        <option key={name}>
                          {name}
                        </option>
                      ))}

                    </select>

                  </label>

                  <label>

                    Last conversation

                    <input
                      value={form.last_call}
                      placeholder="YYYY-MM-DD"
                      onChange={e => setForm({
                        ...form,
                        last_call: e.target.value
                      })}
                    />

                  </label>

                </div>

                <label>

                  Interests

                  <textarea
                    value={form.interests}
                    onChange={e => setForm({
                      ...form,
                      interests: e.target.value
                    })}
                  />

                </label>

                <div className="actions">

                  <button
                    className="primary"
                    disabled={busy}
                  >

                    {editId
                      ? 'Update member'
                      : 'Add member'}

                  </button>

                  {editId && (

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setForm(emptyMember)
                        setEditId(null)
                      }}
                    >
                      Cancel edit
                    </button>

                  )}

                </div>

              </form>

            </details>

            {/* AI CONVERSATION SECTION */}

            {selected && (

              <section className="panel">

                <h3>
                  Reconnect with {selected.name}
                </h3>

                <p>
                  Last conversation: {selected.last_call}
                </p>

                <div className="actions">

                  <button
                    className="primary"
                    disabled={busy}
                    onClick={generate}
                  >
                    Generate conversation ideas
                  </button>

                  <button
                    disabled={busy}
                    onClick={() => run(async () => {

                      await api(
                        `/family/members/${selected.id}/log-call`,
                        'POST'
                      )

                      await refreshMembers()
                    })}
                  >
                    Mark call completed
                  </button>

                  <button
                    disabled={busy}
                    onClick={() => {

                      setForm({
                        name: selected.name,
                        relationship: selected.relationship,
                        language: selected.language,
                        interests: selected.interests,
                        last_call: selected.last_call
                      })

                      setEditId(selected.id)
                    }}
                  >
                    Edit profile
                  </button>

                  <button
                    disabled={busy}
                    onClick={() => {

                      if (!window.confirm(
                        'Delete this profile and its memories?'
                      )) return

                      run(async () => {

                        await api(
                          `/family/members/${selected.id}`,
                          'DELETE'
                        )

                        setPhone('')
                        setCard(null)
                        setSelectedId(null)
                        setMemories([])
                        setSuggestions('')
                        setSuggestionAudio('')
                        setMemoriesUsed(0)
                        setStory('')
                        setConsent(false)
                        setEditId(null)
                        setForm(emptyMember)

                        await refreshMembers()
                      })
                    }}
                  >
                    Remove
                  </button>

                </div>

                {suggestions && (

                  <div className="result">

                    <h4>Personalized conversation</h4>

                    <small>
                      Generated using {memoriesUsed}
                      {' '}saved memories
                    </small>

                    <p>{suggestions}</p>

                    {/* NEW: LISTEN TO AI SUGGESTIONS */}

                    <button
                      className="primary"
                      disabled={busy}
                      onClick={speakSuggestions}
                    >
                      Listen to conversation suggestions
                    </button>

                    {suggestionAudio && (
                      <audio
                        controls
                        src={suggestionAudio}
                      />
                    )}

                  </div>

                )}

              </section>

            )}

          </>

        )}

        {/* MEMORY VAULT */}

        {tab === 'Memory Vault' && selected && (

          <section className="panel">

            <h3>
              Memories of {selected.name}
            </h3>

            <textarea
              rows={5}
              value={story}
              disabled={busy}
              aria-label="Write a family story"
              placeholder="Write a family story..." 
              onChange={e => setStory(e.target.value)}
            />

            <label className="check">

              <input
                type="checkbox"
                checked={consent}
                onChange={e =>
                  setConsent(e.target.checked)
                }
              />

              I have permission to save and use
              this memory.

            </label>

            <button
              className="primary"

              disabled={
                busy ||
                !consent ||
                !story.trim()
              }

              onClick={saveMemory}
            >
              Save memory
            </button>

            <details><summary>Import a family letter</summary>
              <p>With permission, send a short PDF, JPG or PNG to Document AI. Review the extracted text above before saving.</p>
              <input type="file" accept=".pdf,.jpg,.jpeg,.png" disabled={busy} onChange={e=>{
                const f=e.target.files?.[0]
                e.target.value=''
                if(!f || !window.confirm('Send this file to Sarvam for extraction?')) return
                run(async()=>{
                  const data=new FormData()
                  data.append('file',f)
                  const result=await api<{text:string,status:string}>('/stories/letter','POST',data)
                  setStory(prev=>[prev,result.text].filter(Boolean).join('\n'))
                  setConsent(false)
                  if(result.status!=='completed') setError('Partial result. Review the missing sections.')
                })
              }}/>
            </details>
            <h3>Story timeline</h3>
            {memories.map(memory => (

              <article
                className="result"
                key={memory.id}
              >

                <small>
                  {new Date(
                    memory.created_at
                  ).toLocaleDateString()}
                </small>

                <p>{memory.story}</p>
                <div className="actions">
                  <button className="primary" disabled={busy} onClick={()=>follow(memory.id)}>Ask about this next</button>
                  <button disabled={busy} onClick={()=>{
                    if(window.confirm('Permanently remove this memory?')) run(async()=>{
                      await api('/stories/'+memory.id,'DELETE')
                      setMemories(prev=>prev.filter(m=>m.id!==memory.id))
                      setSuggestions('');setSuggestionAudio('');setCard(null);setNote('')
                    })
                  }}>Delete</button>
                </div>
                {card?.id===memory.id && <div className="memory-followups" aria-live="polite">
                  <h4>For your next call</h4>
                  <p className="day5-kicker">Sarvam 105B · {card.context_count} memory excerpts considered</p>
                  <p><strong>Selected source:</strong> {memory.story}</p>
                  <p>Review each question against the source and related memories. Prism provides a model review, not proof of accuracy.</p>
                  {!card.questions.length && <p>No follow-up questions were returned. Try another memory.</p>}
                  {card.questions.map(({question,review}, index)=><div key={index} className="day5-result-card">
                    <p>{question}</p>
                    <small>Prism review · {review}</small>
                    {review!=='Grounded' && <p>Check or revise this question before using it.</p>}
                    <div className="actions">
                      <button onClick={()=>{setTab('Voice Bridge')}}>Record the answer</button>
                      <button onClick={()=>{setStory(prev=>[prev,'Q: '+question+'\nA: '].filter(Boolean).join('\n'));setConsent(false);window.scrollTo(0,0);window.setTimeout(()=>document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Write a family story"]')?.focus(),20)}}>Write the answer</button>
                    </div>
                  </div>)}
                </div>}
                <details><summary>Plan a reunion with Cowork</summary>
                  <ReunionPlanner memoryId={memory.id} initialLanguage={languages.find(([name])=>name===selected.language)?.[1] || 'en-IN'} />
                  <details><summary>Copy a simple memory-only brief</summary>
                    <p>Review or redact the following before sharing. Copying is a manual step, not an Indus Cowork API call.</p>
                    <textarea aria-label="Memory-only reunion brief" readOnly value={'Prepare three interview questions and a 10-minute reunion activity from this memory. Do not add facts. Memory: '+memory.story}/>
                    <button onClick={async e=>{const area=e.currentTarget.previousElementSibling as HTMLTextAreaElement;area.select();try {await navigator.clipboard.writeText(area.value);setNote('Brief copied')}catch {setNote('Press Ctrl+C or Command+C to copy')}}}>Copy brief</button> <span role="status">{note}</span>
                    <p><a href="https://indus.sarvam.ai/" target="_blank" rel="noopener noreferrer">Open Indus Cowork ↗</a></p>
                  </details>
                </details>

              </article>

            ))}

          </section>

        )}

        {/* MULTILINGUAL VOICE BRIDGE */}

        {tab === 'Voice Bridge' && (

          <section className="panel">

            <h3>
              Multilingual family voice bridge
            </h3>

            <div className="form-grid">

              <label>

                Original language

                <select
                  value={source}
                  disabled={busy}
                  onChange={e => {

                    setRaw('')
                    setSource(e.target.value)
                    setTranscript('')
                    setTranslation('')
                    setAudioUrl('')

                  }}
                >

                  {languages.map(([name, code]) => (

                    <option key={code} value={code}>
                      {name}
                    </option>

                  ))}

                </select>

              </label>

              <label>

                Recipient's language

                <select
                  value={target}
                  disabled={busy}
                  onChange={e => {

                    setTarget(e.target.value)
                    setTranslation('')
                    setAudioUrl('')

                  }}
                >

                  {languages.map(([name, code]) => (

                    <option key={code} value={code}>
                      {name}
                    </option>

                  ))}

                </select>

              </label>

            </div>

            {/* DIRECT MICROPHONE RECORDING */}

            <VoiceRecorder
              file={file}
              disabled={busy}
              onRecording={handleVoiceFile}
            />

            {/* AUDIO FILE UPLOAD */}

            <label>

              Or upload a voice recording
              (maximum 30 seconds)

              <input
                type="file"
                accept="audio/*,.m4a,.webm"
                disabled={busy}

                onChange={e => {

                  handleVoiceFile(
                    e.target.files?.[0] || null
                  )

                  e.target.value = ''

                }}
              />

            </label>

            <label className="check">

              <input
                type="checkbox"
                checked={voiceConsent}
                onChange={e =>
                  setVoiceConsent(e.target.checked)
                }
              />

              I have permission to process this
              recording using Sarvam.

            </label>

            {/* SAARAS SPEECH TO TEXT */}

            <button
              className="primary"

              disabled={
                busy ||
                !file ||
                !voiceConsent
              }

              onClick={transcribe}
            >
              Transcribe with Saaras
            </button>
            <button onClick={dictate} disabled={!file || !voiceConsent || busy}>Clean up with Dictate</button>
            {raw && <details><summary>Compare original words</summary><p>{raw}</p></details>}

            <label>

              Original transcript

              <textarea disabled={busy}
                rows={5}
                value={transcript}
                onChange={e => {

                  setTranscript(e.target.value)
                  setTranslation('')
                  setAudioUrl('')

                }}
              />

            </label>

            {/* MAYURA TRANSLATION */}

            <button
              className="primary"

              disabled={
                busy ||
                !transcript.trim()
              }

              onClick={translate}
            >
              Translate with Mayura
            </button>

            <label>

              Translated message

              <textarea disabled={busy}
                rows={5}
                value={translation}
                onChange={e => {

                  setTranslation(e.target.value)
                  setAudioUrl('')

                }}
              />

            </label>

            <div className="actions">

              {/* BULBUL AUDIO PLAYBACK */}

              <button
                className="primary"

                disabled={
                  busy ||
                  !translation.trim()
                }

                onClick={speak}
              >
                Listen using Bulbul
              </button>

              {/* NEW: WHATSAPP SHARING */}

              <button

                disabled={
                  busy ||
                  !translation.trim()
                }

                onClick={shareOnWhatsApp}
              >
                Share on WhatsApp
              </button>

              {/* SAVE VOICE MESSAGE AS MEMORY */}

              <button

                disabled={
                  busy ||
                  !transcript.trim() ||
                  !selected
                }

                onClick={() => {

                  setStory(prev=>[prev.trim(),transcript].filter(Boolean).join('\n'))
                  setConsent(false)
                  setTab('Memory Vault')

                }}
              >
                Review in {selected?.name}’s memories
              </button>

            </div>

            {audioUrl && (
              <audio controls src={audioUrl} />
            )}

          </section>

        )}

        <footer>
          Built for the Sarvam Year-End Hackathon
        </footer>

      </main>

    </div>

  )
}

export default App
