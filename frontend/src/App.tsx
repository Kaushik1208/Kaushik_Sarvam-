
import { useEffect, useState } from 'react'
import './App.css'

const API = import.meta.env.VITE_API_URL ||
  'http://127.0.0.1:8000'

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

type Member = MemberDetails & { id: number }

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

async function api<T>(
  path: string,
  method = 'GET',
  body?: unknown
): Promise<T> {
  const isFile = body instanceof FormData

  const response = await fetch(API + path, {
    method,
    headers: isFile
      ? {}
      : { 'Content-Type': 'application/json' },
    body: body === undefined
      ? undefined
      : isFile ? body : JSON.stringify(body)
  })

  const data = await response.json()

  if (!response.ok) {
    throw new Error(
      typeof data.detail === 'string'
        ? data.detail : 'Request failed'
    )
  }

  return data as T
}

function App() {
  const [tab, setTab] = useState('Family Circle')
  const [members, setMembers] = useState<Member[]>([])
  const [selectedId, setSelectedId] =
    useState<number | null>(null)
  const [form, setForm] = useState(emptyMember)
  const [editId, setEditId] =
    useState<number | null>(null)
  const [memories, setMemories] = useState<Memory[]>([])
  const [story, setStory] = useState('')
  const [consent, setConsent] = useState(false)
  const [suggestions, setSuggestions] = useState('')
  const [memoriesUsed, setMemoriesUsed] = useState(0)

  const [file, setFile] = useState<File | null>(null)
  const [voiceConsent, setVoiceConsent] = useState(false)
  const [source, setSource] = useState('te-IN')
  const [target, setTarget] = useState('en-IN')
  const [transcript, setTranscript] = useState('')
  const [translation, setTranslation] = useState('')
  const [audioUrl, setAudioUrl] = useState('')

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const selected = members.find(m => m.id === selectedId)

  async function refreshMembers() {
    const list = await api<Member[]>('/family/members')
    setMembers(list)
    setSelectedId(current =>
      list.some(m => m.id === current)
        ? current
        : list[0]?.id ?? null
    )
  }

  useEffect(() => {
    api<Member[]>('/family/members')
      .then(list => {
        setMembers(list)
        setSelectedId(list[0]?.id ?? null)
      })
      .catch(err => setError(err.message))
  }, [])

  useEffect(() => {
    if (selectedId === null) return

    let active = true

    api<Memory[]>(`/family/members/${selectedId}/memories`)
      .then(list => {
        if (active) setMemories(list)
      })
      .catch(err => setError(err.message))

    return () => { active = false }
  }, [selectedId])

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl)
    }
  }, [audioUrl])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')

    try {
      await action()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message : 'Something went wrong'
      )
    } finally {
      setBusy(false)
    }
  }

  function selectMember(id: number) {
    setSelectedId(id)
    setSuggestions('')
    setMemories([])
    setMemoriesUsed(0)
  }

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
      await refreshMembers()
    })
  }

  function generate() {
    if (!selected) return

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

      setMemories(await api<Memory[]>(
        `/family/members/${selected.id}/memories`
      ))
    })
  }

  function transcribe() {
    if (!file || !voiceConsent) return

    run(async () => {
      const body = new FormData()
      body.append('file', file)
      body.append('language', source)

      const result = await api<{ transcript: string }>(
        '/voice/transcribe', 'POST', body
      )

      setTranscript(result.transcript)
      setTranslation('')
      setAudioUrl('')
    })
  }

  function translate() {
    run(async () => {
      const result = await api<{
        translated_text: string
      }>('/voice/translate', 'POST', {
        text: transcript,
        source_language: source,
        target_language: target
      })

      setTranslation(result.translated_text)
      setAudioUrl('')
    })
  }

  function speak() {
    run(async () => {
      const response = await fetch(API + '/voice/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: translation,
          language: target,
          speaker: 'priya'
        })
      })

      if (!response.ok) {
        throw new Error('Audio generation failed')
      }

      setAudioUrl(URL.createObjectURL(
        await response.blob()
      ))
    })
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <h1>Roots &amp; Rings</h1>
        <p>Closer to your roots.</p>

        <nav>
          {['Family Circle', 'Memory Vault', 'Voice Bridge']
            .map(item => (
              <button
                key={item}
                className={tab === item ? 'active' : ''}
                disabled={busy}
                onClick={() => setTab(item)}
              >
                {item}
              </button>
            ))}
        </nav>

        <small>Powered by Sarvam AI</small>
      </aside>

      <main>
        <header>
          <h2>{tab}</h2>
          <p>Make every conversation meaningful.</p>
        </header>

        {busy && (
          <div className="notice">Processing…</div>
        )}

        {error && (
          <div className="error" role="alert">{error}</div>
        )}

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
                      ? 'member selected' : 'member'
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

        {tab === 'Family Circle' && (
          <>
            <section className="panel">
              <h3>{editId ? 'Edit profile' : 'Add family member'}</h3>

              <form onSubmit={e => {
                e.preventDefault()
                saveMember()
              }}>
                <div className="form-grid">
                  <label>
                    Name
                    <input required
                      value={form.name}
                      onChange={e => setForm({
                        ...form, name: e.target.value
                      })}
                    />
                  </label>

                  <label>
                    Relationship
                    <input required
                      value={form.relationship}
                      placeholder="Grandmother"
                      onChange={e => setForm({
                        ...form, relationship: e.target.value
                      })}
                    />
                  </label>

                  <label>
                    Language
                    <select
                      value={form.language}
                      onChange={e => setForm({
                        ...form, language: e.target.value
                      })}
                    >
                      {languages.map(([name]) => (
                        <option key={name}>{name}</option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Last conversation
                    <input
                      value={form.last_call}
                      onChange={e => setForm({
                        ...form, last_call: e.target.value
                      })}
                    />
                  </label>
                </div>

                <label>
                  Interests
                  <textarea
                    value={form.interests}
                    onChange={e => setForm({
                      ...form, interests: e.target.value
                    })}
                  />
                </label>

                <button className="primary" disabled={busy}>
                  {editId ? 'Update member' : 'Add member'}
                </button>
              </form>
            </section>

            {selected && (
              <section className="panel">
                <h3>Reconnect with {selected.name}</h3>
                <p>Last conversation: {selected.last_call}</p>

                <div className="actions">
                  <button className="primary"
                    disabled={busy} onClick={generate}>
                    Generate conversation ideas
                  </button>

                  <button disabled={busy}
                    onClick={() => run(async () => {
                      await api(
                        `/family/members/${selected.id}/log-call`,
                        'POST'
                      )
                      await refreshMembers()
                    })}>
                    Mark call completed
                  </button>

                  <button disabled={busy}
                    onClick={() => {
                      setForm({
                        name: selected.name,
                        relationship: selected.relationship,
                        language: selected.language,
                        interests: selected.interests,
                        last_call: selected.last_call
                      })
                      setEditId(selected.id)
                    }}>
                    Edit profile
                  </button>

                  <button disabled={busy}
                    onClick={() => {
                      if (!window.confirm(
                        'Delete this profile and its memories?'
                      )) return

                      run(async () => {
                        await api(
                          `/family/members/${selected.id}`,
                          'DELETE'
                        )
                        setSelectedId(null)
                        setMemories([])
                        setSuggestions('')
                        await refreshMembers()
                      })
                    }}>
                    Remove
                  </button>
                </div>

                {suggestions && (
                  <div className="result">
                    <h4>Personalized conversation</h4>
                    <small>
                      Generated using {memoriesUsed} saved memories
                    </small>
                    <p>{suggestions}</p>
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {tab === 'Memory Vault' && selected && (
          <section className="panel">
            <h3>Memories of {selected.name}</h3>

            <textarea
              rows={5}
              value={story}
              placeholder="Write a family story..."
              onChange={e => setStory(e.target.value)}
            />

            <label className="check">
              <input type="checkbox"
                checked={consent}
                onChange={e => setConsent(e.target.checked)}
              />
              I have permission to save and use this memory.
            </label>

            <button className="primary"
              disabled={busy || !consent || !story.trim()}
              onClick={saveMemory}>
              Save memory
            </button>

            {memories.map(memory => (
              <article className="result" key={memory.id}>
                <small>{new Date(
                  memory.created_at
                ).toLocaleDateString()}</small>
                <p>{memory.story}</p>
              </article>
            ))}
          </section>
        )}

        {tab === 'Voice Bridge' && (
          <section className="panel">
            <h3>Multilingual family voice bridge</h3>

            <div className="form-grid">
              <label>
                Original language
                <select value={source}
                  onChange={e => {
                    setSource(e.target.value)
                    setTranslation('')
                    setAudioUrl('')
                  }}>
                  {languages.map(([name, code]) => (
                    <option key={code} value={code}>{name}</option>
                  ))}
                </select>
              </label>

              <label>
                Recipient's language
                <select value={target}
                  onChange={e => {
                    setTarget(e.target.value)
                    setTranslation('')
                    setAudioUrl('')
                  }}>
                  {languages.map(([name, code]) => (
                    <option key={code} value={code}>{name}</option>
                  ))}
                </select>
              </label>
            </div>

            <label>
              Upload voice recording (maximum 30 seconds)
              <input type="file" accept="audio/*"
                onChange={e => {
                  setFile(e.target.files?.[0] || null)
                  setVoiceConsent(false)
                  setTranscript('')
                  setTranslation('')
                  setAudioUrl('')
                }}
              />
            </label>

            <label className="check">
              <input type="checkbox"
                checked={voiceConsent}
                onChange={e => setVoiceConsent(e.target.checked)}
              />
              I have permission to process this recording using Sarvam.
            </label>

            <button className="primary"
              disabled={busy || !file || !voiceConsent}
              onClick={transcribe}>
              Transcribe with Saaras
            </button>

            <label>
              Original transcript
              <textarea rows={5} value={transcript}
                onChange={e => {
                  setTranscript(e.target.value)
                  setTranslation('')
                  setAudioUrl('')
                }}
              />
            </label>

            <button className="primary"
              disabled={busy || !transcript.trim()}
              onClick={translate}>
              Translate with Mayura
            </button>

            <label>
              Translated message
              <textarea rows={5} value={translation}
                onChange={e => {
                  setTranslation(e.target.value)
                  setAudioUrl('')
                }}
              />
            </label>

            <div className="actions">
              <button className="primary"
                disabled={busy || !translation.trim()}
                onClick={speak}>
                Listen using Bulbul
              </button>

              <button
                disabled={busy || !transcript.trim() || !selected}
                onClick={() => {
                  setStory(transcript)
                  setConsent(false)
                  setTab('Memory Vault')
                }}>
                Preserve as family memory
              </button>
            </div>

            {audioUrl && (
              <audio controls src={audioUrl}/>
            )}
          </section>
        )}

        <footer>Built for the Sarvam Year-End Hackathon</footer>
      </main>
    </div>
  )
}

export default App
