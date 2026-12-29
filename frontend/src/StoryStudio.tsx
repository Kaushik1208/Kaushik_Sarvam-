import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import "./StoryStudio.css";

const apiBase =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? "http://127.0.0.1:8000" : "");
const languages: Record<string, string> = {
  "en-IN": "English", "te-IN": "తెలుగు · Telugu", "hi-IN": "हिन्दी · Hindi",
  "ta-IN": "தமிழ் · Tamil", "kn-IN": "ಕನ್ನಡ · Kannada", "ml-IN": "മലയാളം · Malayalam",
  "bn-IN": "বাংলা · Bengali", "or-IN": "ଓଡ଼ିଆ · Odia", "as-IN": "অসমীয়া · Assamese",
  "pa-IN": "ਪੰਜਾਬੀ · Punjabi", "gu-IN": "ગુજરાતી · Gujarati", "mr-IN": "मराठी · Marathi",
};
const studioUrl = "https://indus.sarvam.ai/creator-studio";
type Config = {
  enabled: boolean;
  max_bytes: number;
  max_seconds: number;
  last_job: { id: string; status: string; target: string } | null;
};
type Job = {
  job_id: string;
  status: string;
  target?: string;
  progress?: number | null;
  exports?: { type: string; download_url: string }[];
  exports_settled?: boolean;
};

async function request<T>(path: string, body?: FormData): Promise<T> {
  let token: string;
  try { token = JSON.parse(sessionStorage.rr || "{}").token || ""; }
  catch { throw new Error("Please sign in again."); }
  const response = await fetch(apiBase + path, {
    method: body ? "POST" : "GET",
    headers: { "X-Session": token },
    body,
    cache: "no-store",
  });
  if (response.status === 401) throw new Error("Please sign in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Content Studio request failed.");
  return data as T;
}

export default function StoryStudio() {
  const [title, setTitle] = useState("A memory from our kitchen");
  const [narration, setNarration] = useState(
    "Every winter, my grandmother taught me to make ariselu using a little brass cup. I still remember the warmth of that kitchen. What recipe would you like to pass down?"
  );
  const [source, setSource] = useState("en-IN");
  const [target, setTarget] = useState("te-IN");
  const [config, setConfig] = useState<Config | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [single, setSingle] = useState(false);
  const [fictional, setFictional] = useState(false);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const briefRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let active = true;
    request<Config>("/studio/config").then((data) => {
      if (!active) return;
      setConfig(data);
      if (data.last_job) setJob({
        job_id: data.last_job.id, status: data.last_job.status, target: data.last_job.target,
      });
    }).catch(() => {
      if (active) setError("Live configuration is unavailable. The manual story guide still works.");
    });
    return () => { active = false; };
  }, []);

  const brief = [
    `Family Story Studio — ${title.trim() || "Untitled story"}`,
    "",
    "Fictional or fully consented single-narrator story; avoid private names, addresses or family recordings.",
    "",
    "Scene 1 — Introduce the object, place or tradition.",
    "Scene 2 — Tell the memory in the narrator's own words.",
    "Scene 3 — Finish with a question for the next family conversation.",
    "",
    "Narration (review before recording):",
    narration.trim(),
    "",
    `Spoken language: ${languages[source]}`,
    `Dub language: ${languages[target]}`,
    "Content Studio settings: one speaker, choose a preset Sarvam voice (Ishita), disable voice cloning, review transcript and export audio and subtitles.",
    "Check all consent and credits in Content Studio before starting the dub. Review the translated result before sharing.",
  ].join("\n");

  function download() {
    const url = URL.createObjectURL(new Blob([brief], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "roots-family-story-brief.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage("Story brief downloaded.");
  }

  async function copy() {
    try { await navigator.clipboard.writeText(brief); setMessage("Story brief copied."); }
    catch {
      briefRef.current?.closest("details")?.setAttribute("open", "");
      briefRef.current?.focus(); briefRef.current?.select(); setMessage("Select and copy the story brief.");
    }
  }

  async function start(e: FormEvent) {
    e.preventDefault();
    if (!config?.enabled || !file || !consent || !single || !fictional || source === target || working) return;
    setWorking(true); setError(""); setMessage("");
    const data = new FormData();
    data.append("file", file, "fictional-story.wav");
    data.append("source", source);
    data.append("target", target);
    data.append("consent", String(consent));
    data.append("single_speaker", String(single));
    data.append("fictional", String(fictional));
    try {
      setJob(await request<Job>("/studio/jobs", data));
      setMessage("Dubbing job submitted. Refresh its progress in a few moments.");
      setFile(null); setConsent(false); setSingle(false); setFictional(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start a dubbing job.");
      // A request may have partially succeeded. Restore the existing job so the user
      // can track it without starting a duplicate billable request.
      try {
        const restored = await request<Config>("/studio/config");
        setConfig(restored);
        if (restored.last_job) setJob({
          job_id: restored.last_job.id, status: restored.last_job.status, target: restored.last_job.target,
        });
      } catch { /* retain original error */ }
    } finally { setWorking(false); }
  }

  async function refresh() {
    if (!job || working) return;
    setWorking(true); setError(""); setMessage("");
    try {
      setJob(await request<Job>(`/studio/jobs/${encodeURIComponent(job.job_id)}`));
      setMessage("Job progress updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to check job status.");
    } finally { setWorking(false); }
  }

  return (
    <section className="story-studio" aria-label="Family Story Studio">
      <div className="studio-heading">
        <div>
          <span className="studio-tag">CONTENT STUDIO</span>
          <h2>Family Story Studio</h2>
        </div>
        <span className="studio-mode">
          {config?.enabled ? "Live API enabled" : config || error ? "Manual handoff" : "Checking access…"}
        </span>
      </div>
      <p>Turn a little family memory into a multilingual narration with audio and subtitles. Start with a short, fictional story.</p>
      <div className="studio-grid">
        <label>Story title <input maxLength={100} value={title} onChange={e => setTitle(e.target.value)} /></label>
        <label>Spoken language
          <select value={source} onChange={e => setSource(e.target.value)}>
            {Object.entries(languages).map(([code, text]) => <option key={code} value={code}>{text}</option>)}
          </select>
        </label>
        <label>Target language
          <select value={target} onChange={e => setTarget(e.target.value)}>
            {Object.entries(languages).map(([code, text]) => <option key={code} value={code}>{text}</option>)}
          </select>
        </label>
      </div>
      {source === target && <p role="alert">Choose a different target language for dubbing.</p>}
      <label>Review and edit fictional narration
        <textarea rows={4} maxLength={1500} value={narration} onChange={e => setNarration(e.target.value)} />
      </label>
      <details className="studio-brief">
        <summary>Review the storyboard and Content Studio settings</summary>
        <label>Story brief
          <textarea ref={briefRef} rows={11} readOnly value={brief} />
        </label>
      </details>
      <div className="studio-actions">
        <button type="button" onClick={copy}>Copy brief</button>
        <button type="button" onClick={download}>Download brief</button>
        <a href={studioUrl} target="_blank" rel="noopener noreferrer">Open Sarvam Content Studio ↗</a>
      </div>
      <p className="studio-note">
        Manual workflow: sign in to Content Studio, create a dub, choose your recording and languages, select a preset voice, check credits, then review audio and subtitles. Copying a brief or opening the site does not run a dub.
      </p>
      {!config?.enabled && <p className="studio-note">Live API dubbing is off unless the project owner enables it after confirming Content Studio access and billing.</p>}
      {config?.enabled && (
        <form className="studio-live" onSubmit={start}>
          <h3>Dub a short story via the API</h3>
          <p>One PCM WAV, 1–{config.max_seconds} seconds and under 3 MB. One target language, preset Ishita voice, no voice cloning. Credits may be used.</p>
          <label>Fictional single-narrator WAV
            <input type="file" accept=".wav,audio/wav,audio/x-wav" onChange={e => {
              const selected = e.target.files?.[0] || null;
              setFile(selected);
              setError(selected && selected.size > config.max_bytes ? "Clip exceeds the 3 MB limit." : "");
            }} />
          </label>
          <label className="studio-check"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> I have permission to process this recording with Sarvam.</label>
          <label className="studio-check"><input type="checkbox" checked={single} onChange={e => setSingle(e.target.checked)} /> There is exactly one speaker.</label>
          <label className="studio-check"><input type="checkbox" checked={fictional} onChange={e => setFictional(e.target.checked)} /> This is fictional demo audio and contains no private family data.</label>
          <button type="submit" disabled={!file || file.size > config.max_bytes || !consent || !single || !fictional || source === target || working}>
            {working ? "Please wait…" : "Start consented dubbing job"}
          </button>
        </form>
      )}
      {job && (
        <div className="studio-live" aria-label="Your latest dubbing job">
          <h3>Your latest dubbing job</h3>
          <p>Status: <strong>{job.status.replaceAll("_", " ")}</strong>{job.target && ` · ${languages[job.target] || job.target}`}</p>
          {typeof job.progress === "number" && <progress value={job.progress} max={100} aria-label="Dubbing progress" />}
          <button type="button" onClick={refresh} disabled={working}>Refresh job status</button>
          {job.status === "completed" && !job.exports_settled && <p>Dub complete; exports may still be preparing. Refresh again later.</p>}
          {job.exports?.map(item => (
            <a key={item.type} href={item.download_url} target="_blank" rel="noopener noreferrer">
              Download {item.type === "audio" ? "narration audio" : "subtitles"} ↗
            </a>
          ))}
          {Boolean(job.exports?.length) && <p className="studio-note">Download links are private and time-limited. Review before sharing and refresh status if links expire.</p>}
        </div>
      )}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert" className="studio-error">{error}</p>}
    </section>
  );
}
