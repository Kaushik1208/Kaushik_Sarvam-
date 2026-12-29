import { createPortal } from "react-dom";
import { useEffectEvent, useEffect, useRef, useState } from "react";
import { Phone, Video } from "lucide-react";
type EventRow = { id: number; sender: number; payload: string };
type Props = {
  to: number;
  name: (id: number) => string;
  events: EventRow[];
  send: (to: number, data: unknown) => Promise<unknown>;
  fail: (s: string) => void;
};
export default function Calls({ to, name, events, send, fail }: Props) {
  const peer = useRef<RTCPeerConnection | null>(null),
    stream = useRef<MediaStream | null>(null);
  const local = useRef<HTMLVideoElement>(null),
    remote = useRef<HTMLVideoElement>(null);
  const who = useRef(0),
    session = useRef(""),
    last = useRef(0);
  const [status, setStatus] = useState(""),
    [invite, setInvite] = useState<RTCSessionDescriptionInit | null>(null);
  const [video, setVideo] = useState(false),
    [partner, setPartner] = useState(0);
  function close(notify = true) {
    if (notify && who.current)
      void send(who.current, { call: session.current, end: true }).catch(
        () => {},
      );
    who.current = 0;
    session.current = "";
    peer.current?.close();
    peer.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setStatus("");
    setInvite(null);
  }
  async function connect(
    id: number,
    cam: boolean,
    offer?: RTCSessionDescriptionInit,
  ) {
    who.current = id;
    setVideo(cam);
    setPartner(id);
    if (!offer) session.current = crypto.randomUUID?.() || String(Date.now());
    const call = session.current;
    setInvite(null);
    setStatus("Connecting");
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: cam,
      });
      if (session.current !== call) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = media;
      if (local.current) local.current.srcObject = media;
      const pc = new RTCPeerConnection({
        iceServers: import.meta.env.VITE_STUN_URL
          ? [{ urls: import.meta.env.VITE_STUN_URL }]
          : [],
      });
      peer.current = pc;
      media.getTracks().forEach((t) => pc.addTrack(t, media));
      pc.ontrack = (e) => {
        if (remote.current) remote.current.srcObject = e.streams[0];
      };
      pc.onconnectionstatechange = () => {
        if (session.current !== call) return;
        if (pc.connectionState === "connected") setStatus("Connected");
        if (pc.connectionState === "failed") {
          fail("Could not connect these networks. Try the same Wi-Fi.");
          close();
        }
      };
      if (offer) await pc.setRemoteDescription(offer);
      await pc.setLocalDescription(
        offer ? await pc.createAnswer() : await pc.createOffer(),
      );
      if (pc.iceGatheringState !== "complete")
        await new Promise((resolve) => {
          pc.onicegatheringstatechange = () => {
            if (pc.iceGatheringState === "complete") resolve(true);
          };
          setTimeout(resolve, 4000);
        });
      if (session.current !== call) return;
      await send(id, { call, cam, sdp: pc.localDescription });
      if (!offer && pc.connectionState !== "connected") setStatus("Calling");
    } catch {
      if (call === session.current) {
        close();
        fail("Call failed. Check permissions and use localhost or HTTPS.");
      }
    }
  }
  const receive = useEffectEvent(() => {
    for (const row of events) {
      if (row.id <= last.current) continue;
      last.current = row.id;
      let data;
      try { data = JSON.parse(row.payload); } catch { continue; }
      if (!data || typeof data !== "object") continue;
      if (data.sdp?.type === "offer" && !who.current) {
        who.current = row.sender;
        session.current = data.call;
        setVideo(data.cam);
        setPartner(row.sender);
        setInvite(data.sdp);
        setStatus("Incoming");
      } else if (row.sender === who.current && data.call === session.current) {
        if (data.end) close(false);
        else if (data.sdp?.type === "answer")
          void peer.current
            ?.setRemoteDescription(data.sdp)
            .catch(() => close());
      }
    }
  });
  useEffect(() => {
    const id = setTimeout(() => receive(), 0);
    return () => clearTimeout(id);
  }, [events]);
  const timeout = useEffectEvent(() => { close(); fail("Call timed out. Try a voice note or check the network."); });
  useEffect(() => {
    if (!status || status === "Connected") return;
    const t = setTimeout(() => timeout(), 40000);
    return () => clearTimeout(t);
  }, [status]);
  useEffect(
    () => () => {
      peer.current?.close();
      stream.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  return (
    <>
      {to > 0 && (
        <>
          <button
            title="Voice call"
            disabled={!!status}
            onClick={() => connect(to, false)}
          >
            <Phone />
          </button>
          <button
            title="Video call"
            disabled={!!status}
            onClick={() => connect(to, true)}
          >
            <Video />
          </button>
        </>
      )}
      {status &&
        createPortal(
          <div className="calling">
            <strong>
              {status} · {video ? "Video" : "Voice"} · {name(partner)}
            </strong>
            <video
              hidden={!video || !!invite}
              ref={remote}
              autoPlay
              playsInline
            />
            <video
              hidden={!video || !!invite}
              ref={local}
              autoPlay
              muted
              playsInline
            />
            {invite && (
              <button onClick={() => connect(partner, video, invite)}>
                Accept
              </button>
            )}
            <button onClick={() => close()}>
              {invite ? "Decline" : "End call"}
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
