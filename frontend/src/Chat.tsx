import { useEffectEvent, useEffect, useState, useRef } from "react";
import {
  Send,
  Mic,
  ImagePlus,
  Languages,
  Heart,
  Volume2,
  Sparkles,
  ArrowLeft,
  BookOpen,
  Users,
  LogOut,
  MessageCircle,
  Search,
  Globe,
  Check,
  CornerUpLeft,
} from "lucide-react";
import App from "./App";
import VoiceRecorder from "./VoiceRecorder";
import Calls from "./Calls";
import Day5Tools, { type Day5Tool } from "./Day5Tools";
import "./Chat.css";

const base =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? "http://127.0.0.1:8000" : "");
const langs: Record<string, string> = {
  en: "English",
  te: "తెలుగు",
  hi: "हिन्दी",
  ta: "தமிழ்",
  kn: "ಕನ್ನಡ",
  ml: "മലയാളം",
  mr: "मराठी",
  bn: "বাংলা",
  gu: "ગુજરાતી",
  pa: "ਪੰਜਾਬੀ",
  od: "ଓଡ଼ିଆ",
};
type Account = { name: string; id: number; token: string };
type Person = { name: string; id: number; seen: number };
type Msg = {
  id: number;
  sender: number;
  recipient: number;
  body: string;
  lang: string;
  mime: string;
  sent: number;
};
type Sync = {
  people: Person[];
  messages: Msg[];
  events: { id: number; sender: number; payload: string }[];
};
async function request(
  path: string,
  method = "GET",
  body?: unknown,
  media = false,
) {
  const token = JSON.parse(sessionStorage.rr || "{}").token || "";
  const r = await fetch(base + path, {
    method,
    headers: {
      "X-Session": token,
      ...(body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
    },
    body: body instanceof FormData ? body : JSON.stringify(body),
  }).catch(() => { throw new Error("Connection lost. Keep the backend running and open its URL. Your draft will be kept."); });
  if (!r.ok) {
    if (r.status === 401 && path.startsWith("/chat/") && path !== "/chat/account" && token) { sessionStorage.removeItem("rr"); location.reload(); }
    const e = await r.json().catch(() => ({}));
    throw Error(
      typeof e.detail === "string"
        ? e.detail
        : "Check your input and connection.",
    );
  }
  return media ? r.blob() : r.json();
}
function Attachment({ m }: { m: Msg }) {
  const [src, set] = useState("");
  useEffect(() => {
    let url = "",
      active = true;
    request("/chat/media/" + m.id, "GET", undefined, true)
      .then((b) => {
        if (active) {
          url = URL.createObjectURL(b);
          set(url);
        }
      })
      .catch(() => set("error"));
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [m.id]);
  return src === "error" ? (
    <small>Attachment unavailable</small>
  ) : !src ? null : m.mime.startsWith("image") ? (
    <img src={src} alt="Shared photo" />
  ) : (
    <audio src={src} controls />
  );
}
function language(value: string, set: (l: string) => void, label: string) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      {Object.entries(langs).map(([k, n]) => (
        <option key={k} value={k + "-IN"}>
          {n}
        </option>
      ))}
    </select>
  );
}
export default function Chat() {
  const [me, setMe] = useState<Account | null>(() =>
    JSON.parse(sessionStorage.rr || "null"),
  );
  const [register, setRegister] = useState(true),
    [error, fail] = useState("");
  if (!me)
    return (
      <main className="welcome">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const fields = Object.fromEntries(new FormData(e.currentTarget));
            try {
              const u = await request("/chat/account", "POST", {
                ...fields,
                register,
              });
              sessionStorage.rr = JSON.stringify(u);
              setMe(u);
            } catch (e) {
              fail(String(e));
            }
          }}
        >
          <Heart />
          <h1>Roots & Rings</h1>
          <p>One family space for conversations, calls and stories.</p>
          <label>
            Your name
            <input name="name" required maxLength={32} />
          </label>
          <label>
            Password · 8+ characters
            <input name="password" required type="password" minLength={8} />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary">
            {register ? "Join family" : "Sign in"}
          </button>
          <button
            type="button"
            onClick={() => {
              fail("");
              setRegister(!register);
            }}
          >
            {register ? "Already joined? Sign in" : "Create account"}
          </button>
          <small>
            Public household demo. Registered participants share the family
            group and vault. Use fictional names and stories, not personal data.
          </small>
        </form>
      </main>
    );
  return <Room me={me} />;
}
function Room({ me }: { me: Account }) {
  const [now, clock] = useState(() => Date.now()),
    [tool, startTool] = useState("Family Circle");
  const [people, setPeople] = useState<Person[]>([]),
    [all, setAll] = useState<Msg[]>([]),
    [events, setEvents] = useState<Sync["events"]>([]);
  const [to, choose] = useState(0),
    [text, write] = useState(""),
    [search, find] = useState(""),
    [error, fail] = useState("");
  const [inviteNotice, setInviteNotice] = useState("");
  const [largeText, setLargeText] = useState(() => localStorage.getItem("rrLargeText") === "1");
  const [connectionLost, setConnectionLost] = useState(false);
  const [target, read] = useState(localStorage["read" + me.id] || "en-IN"),
    [source, speak] = useState(localStorage["write" + me.id] || "en-IN");
  const [translating, setTranslating] = useState<string[]>([]);
  const [versions, setVersions] = useState<Record<string, string>>({}),
    [automatic, auto] = useState(false);
  const [file, attach] = useState<File | null>(null),
    [mic, record] = useState(false),
    [tools, open] = useState(false),
    [list, show] = useState(true);
  const [aiTool, setAiTool] = useState<Day5Tool | null>(null);
  const composeRef = useRef<HTMLTextAreaElement>(null);
  const [save, keep] = useState(""),
    [profiles, setProfiles] = useState<Person[]>([]),
    [busy, wait] = useState(false);
  const bottom = useRef<HTMLDivElement>(null),
    pending = useRef(new Set<string>()),
    player = useRef<HTMLAudioElement>(null);
  const contacts = [
    { id: 0, name: "Family room", seen: 0 },
    ...people.filter((p) => p.id !== me.id),
  ];
  function name(id: number) {
    return id === me.id
      ? me.name
      : contacts.find((p) => p.id === id)?.name || "Family";
  }
  function belongs(m: Msg, id: number) {
    return id === 0
      ? m.recipient === 0
      : m.recipient !== 0 && (m.sender === id || m.recipient === id);
  }
  const thread = all.filter((m) => belongs(m, to));
  useEffect(() => {
    let active = true,
      after = 0,
      signal = 0,
      t = 0;
    async function poll() {
      try {
        const r: Sync = await request(
          "/chat/sync?after=" + after + "&signal=" + signal,
        );
        if (!active) return;
        clock(Date.now());
        setConnectionLost(false);
        setPeople(r.people);
        if (r.messages.length) {
          after = r.messages[r.messages.length - 1].id;
          setAll((prev) => prev.concat(r.messages));
        }
        if (r.events.length) {
          signal = r.events[r.events.length - 1].id;
          setEvents(r.events);
        }
      } catch {
        if (active) setConnectionLost(true);
      }
      if (active) t = window.setTimeout(poll, 1200);
    }
    poll();
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, []);
  useEffect(() => {
    const scroller = bottom.current?.parentElement;
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }, [to, thread.length, tools]);
  async function translate(m: Msg, lang: string) {
    const key = m.id + lang;
    if (pending.current.has(key) || Object.hasOwn(versions, key)) return;
    fail("");
    pending.current.add(key);
    setTranslating(old => [...old, key]);
    try {
      const val = await request("/chat/translate/" + m.id + "/" + lang, "POST");
      setVersions((p) => ({ ...p, [key]: val }));
    } catch (e) {
      fail(String(e));
      auto(false);
    } finally {
      pending.current.delete(key);
      setTranslating(old => old.filter(k => k !== key));
    }
  }
  const translateRecent = useEffectEvent(() => {
    if (automatic)
      thread
        .filter(
          (m) =>
            (m.body || m.mime.startsWith("audio")),
        )
        .slice(-20)
        .forEach((m) => void translate(m, target));
  });
  useEffect(() => {
    translateRecent();
  }, [automatic, target, to, all]);
  async function run(fn: () => Promise<void>) {
    wait(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  function send() {
    if (busy || (!text.trim() && !file)) return;
    run(async () => {
      const f = new FormData();
      f.append("body", text);
      f.append("lang", source);
      f.append("to", String(to));
      if (file) f.append("file", file);
      await request("/chat/send", "POST", f);
      write("");
      attach(null);
      record(false);
    });
  }
  function voice(value: string, lang: string) {
    run(async () => {
      const b = await request(
        "/voice/speak",
        "POST",
        { text: value, language: lang, speaker: "priya" },
        true,
      );
      if (player.current) {
        URL.revokeObjectURL(player.current.src);
        player.current.src = URL.createObjectURL(b);
        await player.current.play();
      }
    });
  }
  function switchTo(id: number) {
    if (id !== to && (file || text) && !confirm("Discard your unsent message?"))
      return;
    if (id !== to) {
      write("");
      attach(null);
      record(false);
      setAiTool(null);
      keep("");
      player.current?.pause();
    }
    choose(id);
    show(false);
    fail("");
  }
  function useAiDraft(value: string, lang: string) {
    if (!value.trim()) return false;
    if (text.trim() && !window.confirm("Replace your existing unsent draft with this AI suggestion?")) return false;
    write(value.slice(0, 1000));
    speak(lang);
    localStorage.setItem("write" + me.id, lang);
    window.setTimeout(() => composeRef.current?.focus(), 20);
    return true;
  }
  return (
    <>
      <div
        className={"messenger " + (list ? "listing" : "reading") + (largeText ? " chat-large" : "")}
        hidden={tools}
      >
        <aside aria-label="Chats">
          <div className="bar">
            <h2>Roots &amp; Rings</h2>
            <button
              title="Sign out"
              onClick={async () => {
                await request("/chat/logout", "POST").catch(() => {});
                sessionStorage.removeItem("rr");
                location.reload();
              }}
            >
              <LogOut />
            </button>
          </div>
          <div className="account">
            <b>{me.name}</b> · My reading language{" "}
            {language(
              target,
              (v) => {
                read(v);
                localStorage.setItem("read" + me.id, v);
              },
              "My reading language",
            )}
          </div>
          <div className="chat-list-title">Chats <button title="Invite family" onClick={() => { if (navigator.clipboard) { navigator.clipboard.writeText(location.origin).then(() => setInviteNotice("Link copied. Share only with invited family.")).catch(() => setInviteNotice(location.origin)); } else setInviteNotice(location.origin); }}>Invite</button></div>
          {inviteNotice && <p className="invite-notice" role="status">{inviteNotice} <button onClick={() => setInviteNotice("")}>Dismiss</button></p>}
          <div className="bar search">
            <Search />
            <input
              placeholder="Find a conversation"
              value={search}
              onChange={(e) => find(e.target.value)}
            />
          </div>
          {contacts
            .filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))
            .map((p) => {
              const last = all.filter((m) => belongs(m, p.id)).at(-1);
              return (
                <button
                  key={p.id}
                  disabled={busy}
                  className={"contact " + (p.id === to ? "chosen" : "")}
                  onClick={() => switchTo(p.id)}
                >
                  <i>{p.id ? p.name[0] : <Users />}</i>
                  <span>
                    <b>{p.name}</b>
                    <small>
                      {last?.body ||
                        (last
                          ? "Attachment"
                          : p.id
                            ? "Start a conversation"
                            : "Everyone in this household")}
                    </small>
                  </span>
                </button>
              );
            })}
          <button className="drawer" onClick={() => open(true)}>
            <BookOpen /> Family tools & memories
          </button>
        </aside>
        <section className="conversation">
          <div className="bar top">
            <button className="back" aria-label="Back to chats" onClick={() => show(true)}>
              <ArrowLeft />
            </button>
            <i>{to ? name(to)[0] : <Users />}</i>
            <div className="grow">
              <b>{name(to)}</b>
              <small>
                {!to
                  ? people.length + " members"
                  : now / 1000 -
                        (contacts.find((p) => p.id === to)?.seen || 0) <
                      15
                    ? "Online"
                    : "Away"}
              </small>
            </div>
            <Calls
              to={to}
              events={events}
              name={name}
              fail={fail}
              send={(id, data) =>
                request("/chat/signal?to=" + id, "POST", data)
              }
            />
            <button className="text-size" title="Change chat text size" aria-label="Large chat text" aria-pressed={largeText} onClick={() => { setLargeText(!largeText); localStorage.setItem("rrLargeText", largeText ? "0" : "1"); }}>Aa</button>
            <button title="Family tools" onClick={() => open(true)}>
              <BookOpen />
            </button>
          </div>
          <div className="bar translate">
            <Globe />
            Read in{" "}
            {language(
              target,
              (v) => {
                read(v);
                localStorage.setItem("read" + me.id, v);
              },
              "Read in",
            )}
            <button aria-pressed={automatic} onClick={() => auto(!automatic)}>
              {automatic ? "✓ Auto on" : "Auto translate"}
            </button>
          </div>
          <div className="thread">
            {!thread.length && (
              <div className="empty">
                <MessageCircle />
                <h2>What do you remember?</h2>
                <p>
                  Start a story together. Ask about a recipe, a place or an
                  ordinary day.
                </p>
                <button
                  onClick={() =>
                    write("Which family recipe should we learn together?")
                  }
                >
                  Ask about a recipe
                </button>
                {!to && (
                  <p>
                    Open the same address in another browser and join with a
                    second name for a private chat.
                  </p>
                )}
              </div>
            )}
            {thread.map((m) => {
              const version = versions[m.id + target],
                value = version || m.body;
              return (
                <article
                  key={m.id}
                  className={m.sender === me.id ? "mine" : ""}
                >
                  <small>
                    {name(m.sender)} ·{" "}
                    {new Date(m.sent * 1000).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </small>
                  {m.mime && <Attachment m={m} />}
                  {m.body && <p>{m.body}</p>}
                  {version && (
                    <div className="converted">
                      {langs[target.split("-")[0]]} · {version}
                    </div>
                  )}
                  <div className="bar">
                    {(m.body || m.mime.startsWith("audio")) && (
                      <button
                        onClick={() => translate(m, target)}
                        disabled={translating.includes(m.id + target)}
                        title="Translate"
                      >
                        <Languages />
                        {translating.includes(m.id + target) ? "Translating…" : version ? "Translated" : m.body ? "Translate" : "Transcribe"}
                      </button>
                    )}
                    {value && (
                      <>
                        <button
                          title="Listen"
                          onClick={() =>
                            voice(value, version ? target : m.lang)
                          }
                        >
                          <Volume2 />
                        </button>
                        <button
                          title="Save to shared vault"
                          onClick={() =>
                            run(async () => {
                              setProfiles(await request("/family/members"));
                              keep(value);
                            })
                          }
                        >
                          <Heart />
                        </button>
                        <button
                          title="Quote reply"
                          onClick={() =>
                            write("“" + value.slice(0, 90) + "”\n")
                          }
                        >
                          <CornerUpLeft />
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
            <div ref={bottom} />
          </div>
          <div className="dock">
            <div className="dock-tools">
            {connectionLost && <div className="connection-status" role="status">Connection lost. Reconnecting automatically…</div>}
            {error && (
              <button role="alert" className="error" onClick={() => fail("")}>
                {error} ×
              </button>
            )}
            {save && (
              <div>
                Save to the shared vault with permission
                {profiles.map((p) => (
                  <button
                    key={p.id}
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await request(
                          "/family/members/" + p.id + "/memories",
                          "POST",
                          { story: save },
                        );
                        keep("");
                      })
                    }
                  >
                    {p.name}
                  </button>
                ))}
                {!profiles.length && (
                  <button onClick={() => open(true)}>
                    Create a family profile first
                  </button>
                )}
                <button onClick={() => keep("")}>Cancel</button>
              </div>
            )}
            {mic && (
              <VoiceRecorder file={file} disabled={busy} onRecording={attach} />
            )}
            {file && (
              <button onClick={() => attach(null)}>{file.name} ×</button>
            )}
            <div className="bar shortcuts">
              Write in {language(source, v => { speak(v); localStorage.setItem("write" + me.id, v); }, "Write in")}
              <button className="family-ai-shortcut" aria-haspopup="dialog" disabled={busy} onClick={() => setAiTool("replies")}>
                <Sparkles aria-hidden="true" /> Family AI tools
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    if ((text.trim() && !window.confirm("Replace your existing draft with new AI ideas?")) || !window.confirm("Send the selected family name and a general conversation prompt to Sarvam? Only use details you have permission to share.")) return;
                    const result = await request(
                      "/conversation-starter",
                      "POST",
                      {
                        member: to ? name(to) : "family",
                        language: langs[source.split("-")[0]],
                        interests:
                          "Ask about a shared tradition or childhood memory",
                        last_call: "Unknown",
                      },
                    );
                    write(result.suggestions.slice(0, 1000));
                  })
                }
              >
                <Sparkles /> AI ideas
              </button>
              <button
                disabled={busy || !text.trim()}
                onClick={() =>
                  run(async () => {
                    const r = await request("/voice/translate", "POST", {
                      text,
                      source_language: "auto",
                      target_language: target,
                    });
                    write(r.translated_text);
                    speak(target);
                    localStorage.setItem("write" + me.id, target);
                  })
                }
              >
                <Languages /> Translate draft
              </button>
            </div>
            <details className="extras">
              <summary>More shortcuts</summary>
              <div className="bar">
                {["Family Circle", "Memory Vault", "Voice Bridge"].map((t) => (
                  <button
                    key={t}
                    onClick={() => {
                      startTool(t);
                      open(true);
                    }}
                  >
                    {t}
                  </button>
                ))}
                {([
                  ["replies", "Smart replies"],
                  ["summary", "Chat summary"],
                  ["coach", "Voice coach"],
                  ["reunion", "Reunion planner"],
                  ["studio", "Story Studio"],
                ] as const).map(([id, label]) => (
                  <button key={id} aria-haspopup="dialog" disabled={busy} onClick={() => setAiTool(id)}>{label}</button>
                ))}
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      if (
                        !confirm(
                          "Send all messages and voice notes in this chat to Sarvam for translation? This uses credits.",
                        )
                      )
                        return;
                      for (const m of thread)
                        if (m.body || m.mime.startsWith("audio"))
                          await translate(m, target);
                    })
                  }
                >
                  Translate entire chat
                </button>
              </div>
            </details>
            </div>
            <div className="bar compose">
              <label title="Attach photo">
                <ImagePlus />
                <input
                  hidden
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    record(false);
                    attach(e.target.files?.[0] || null);
                    e.target.value = "";
                  }}
                />
              </label>
              <button
                title="Voice note"
                onClick={() => {
                  attach(null);
                  record(!mic);
                }}
              >
                <Mic />
              </button>
              <textarea
                ref={composeRef}
                aria-label="Write a message"
                disabled={busy}
                maxLength={1000}
                rows={1}
                value={text}
                onChange={(e) => write(e.target.value)}
                placeholder="Write a message…"
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    send();
                  }
                }}
              />
              <button
                className="send"
                disabled={busy || (!file && !text.trim())}
                title="Send"
                onClick={send}
              >
                {busy ? <Check /> : <Send />}
              </button>
            </div>
            <small className="privacy-note">
              AI actions send content to Sarvam. Share only with permission.
            </small>
            <audio ref={player} />
          </div>
        </section>
      </div>
      {aiTool && !tools && (
        <Day5Tools key={to} to={to} chatName={to ? name(to) : "Family room"} readLanguage={target} writeLanguage={source}
          initialTool={aiTool} onClose={() => setAiTool(null)} onDraft={useAiDraft} />
      )}
      {tools && (
        <>
          <button className="returnChat" onClick={() => open(false)}>
            ← Return to chats
          </button>
          <App initialTab={tool} />
        </>
      )}
    </>
  );
}
