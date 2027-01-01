"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera, CameraOff, Mic, MicOff, MonitorUp, PhoneOff, Video, VideoOff,
  LoaderCircle, Users, RefreshCw, Wifi,
} from "lucide-react";
import {
  Room, RoomEvent, Track,
  type Participant, type Track as LKTrack,
} from "livekit-client";

type CallStatus = "connecting" | "connected" | "reconnecting" | "error";

export function CallRoom({
  roomName,
  participantName = "مهمان",
  onClose,
}: {
  roomName: string;
  participantName?: string;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLDivElement>(null);
  const roomRef = useRef<Room | null>(null);
  const [status, setStatus] = useState<CallStatus>("connecting");
  const [error, setError] = useState("");
  const [micOn, setMicOn] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [count, setCount] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [busyControl, setBusyControl] = useState<"mic" | "camera" | "screen" | null>(null);

  const attachTrack = useCallback((track: LKTrack) => {
    const container = track.kind === Track.Kind.Video ? videoRef.current : audioRef.current;
    if (!container) return;
    const elements = track.attach();
    elements.forEach((element) => {
      if (track.kind === Track.Kind.Video) {
        element.className = "call-video";
        if (!container.contains(element)) container.appendChild(element);
      } else {
        element.style.display = "none";
        if (!container.contains(element)) container.appendChild(element);
      }
    });
  }, []);

  const detachTrack = useCallback((track: LKTrack) => {
    track.detach().forEach((element) => element.remove());
  }, []);

  useEffect(() => {
    let alive = true;
    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
      stopLocalTrackOnUnpublish: true,
    });
    roomRef.current = room;

    const updateCount = () => {
      if (alive) setCount(room.remoteParticipants.size + 1);
    };
    const onSubscribed = (track: LKTrack) => attachTrack(track);
    const onUnsubscribed = (track: LKTrack) => detachTrack(track);
    const onLocalPublished = (publication: { track?: LKTrack | null }) => {
      if (publication.track) attachTrack(publication.track);
    };
    const onLocalUnpublished = (publication: { track?: LKTrack | null; source?: Track.Source }) => {
      if (publication.track) detachTrack(publication.track);
      if (publication.source === Track.Source.ScreenShare) setScreenOn(false);
      if (publication.source === Track.Source.Camera) setCameraOn(false);
    };
    const onReconnecting = () => { if (alive) setStatus("reconnecting"); };
    const onReconnected = () => { if (alive) { setStatus("connected"); setError(""); updateCount(); } };
    const onDisconnected = () => {
      if (alive) {
        setStatus("error");
        setError("ارتباط با اتاق قطع شد. می‌توانی دوباره تلاش کنی.");
        setMicOn(false);
        setCameraOn(false);
        setScreenOn(false);
      }
    };

    room
      .on(RoomEvent.TrackSubscribed, onSubscribed)
      .on(RoomEvent.TrackUnsubscribed, onUnsubscribed)
      .on(RoomEvent.ParticipantConnected, updateCount)
      .on(RoomEvent.ParticipantDisconnected, updateCount)
      .on(RoomEvent.LocalTrackPublished, onLocalPublished)
      .on(RoomEvent.LocalTrackUnpublished, onLocalUnpublished)
      .on(RoomEvent.Reconnecting, onReconnecting)
      .on(RoomEvent.Reconnected, onReconnected)
      .on(RoomEvent.Disconnected, onDisconnected);

    async function connect() {
      try {
        setStatus("connecting");
        setError("");
        const response = await fetch("/api/livekit/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ room: roomName, name: participantName }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "دریافت مجوز ورود به تماس انجام نشد.");
        if (typeof data.url !== "string" || typeof data.token !== "string") {
          throw new Error("پاسخ سرور تماس معتبر نیست.");
        }
        await room.connect(data.url, data.token, { autoSubscribe: true });
        if (!alive) { await room.disconnect(); return; }

        // Microphone is enabled only after an explicit browser permission prompt.
        await room.localParticipant.setMicrophoneEnabled(true);
        if (!alive) { await room.disconnect(); return; }
        setMicOn(true);

        room.remoteParticipants.forEach((participant: Participant) => {
          participant.trackPublications.forEach((publication) => {
            if (publication.track) attachTrack(publication.track);
          });
        });
        updateCount();
        setStatus("connected");
      } catch (cause) {
        if (alive) {
          setStatus("error");
          setError(cause instanceof Error ? cause.message : "اتصال به سرویس تماس برقرار نشد.");
        }
      }
    }

    void connect();

    return () => {
      alive = false;
      room.removeAllListeners();
      void room.disconnect();
      roomRef.current = null;
      setMicOn(false);
      setCameraOn(false);
      setScreenOn(false);
    };
  }, [roomName, participantName, attempt, attachTrack, detachTrack]);

  async function toggleMic() {
    const room = roomRef.current;
    if (!room || status !== "connected" || busyControl) return;
    const next = !micOn;
    setBusyControl("mic");
    try {
      await room.localParticipant.setMicrophoneEnabled(next);
      setMicOn(next);
      setError("");
    } catch {
      setError("دسترسی میکروفون فعال نشد. مجوز مرورگر و دستگاه ورودی را بررسی کن.");
    } finally { setBusyControl(null); }
  }

  async function toggleCamera() {
    const room = roomRef.current;
    if (!room || status !== "connected" || busyControl) return;
    const next = !cameraOn;
    setBusyControl("camera");
    try {
      await room.localParticipant.setCameraEnabled(next);
      setCameraOn(next);
      const publication = room.localParticipant.getTrackPublication(Track.Source.Camera);
      if (next && publication?.track) attachTrack(publication.track);
      else if (!next && publication?.track) detachTrack(publication.track);
      setError("");
    } catch {
      setError("دسترسی دوربین فعال نشد. مجوز مرورگر و تنظیمات دستگاه را بررسی کن.");
    } finally { setBusyControl(null); }
  }

  async function toggleScreen() {
    const room = roomRef.current;
    if (!room || status !== "connected" || busyControl) return;
    const next = !screenOn;
    setBusyControl("screen");
    try {
      await room.localParticipant.setScreenShareEnabled(next);
      setScreenOn(next);
      const publication = room.localParticipant.getTrackPublication(Track.Source.ScreenShare);
      if (next && publication?.track) attachTrack(publication.track);
      else if (!next && publication?.track) detachTrack(publication.track);
      setError("");
    } catch {
      setError("اشتراک صفحه در این مرورگر یا دستگاه پشتیبانی نمی‌شود یا لغو شده است.");
    } finally { setBusyControl(null); }
  }

  return (
    <section className="panel call-panel live-call-panel">
      <div className="page-heading">
        <div>
          <span className="mini-label">NEXUS REALTIME</span>
          <h1>اتاق ارتباط زنده</h1>
          <p>اتاق <bdi>{roomName}</bdi> · ورود با نام {participantName || "مهمان"}</p>
        </div>
        <span className={status === "connected" ? "badge-soft badge-ready" : "badge-soft"}>
          {status === "connected" ? <><span className="status-dot" /> متصل</> :
            status === "reconnecting" ? <><Wifi size={13} /> اتصال مجدد</> :
            status === "connecting" ? <><LoaderCircle size={13} className="spin" /> در حال اتصال</> : "قطع اتصال"}
        </span>
      </div>

      {status === "connecting" && <div className="empty-state">
        <div className="empty-illustration"><LoaderCircle className="spin" /></div>
        <h3>در حال اتصال به NEXUS…</h3>
        <p>درخواست مجوز میکروفون را در مرورگر تأیید کن.</p>
      </div>}

      {status === "reconnecting" && <div className="notice call-reconnecting"><Wifi size={15} /> ارتباط ناپایدار شده؛ در حال تلاش برای اتصال مجدد…</div>}

      {status === "error" && <div className="empty-state">
        <div className="empty-illustration"><VideoOff /></div>
        <h3>اتصال برقرار نشد</h3>
        <p>{error}</p>
        <button className="secondary-button" onClick={() => setAttempt((value) => value + 1)}><RefreshCw size={15} /> تلاش دوباره</button>
      </div>}

      {status === "connected" && <>
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="call-videos" ref={videoRef} />
        <div ref={audioRef} aria-hidden="true" />
        <div className="call-roster"><Users size={15} /> {count} نفر در اتاق</div>
        <div className="call-controls">
          <button className={micOn ? "call-control" : "call-control danger"} onClick={() => void toggleMic()} disabled={busyControl !== null}>
            {micOn ? <Mic size={17} /> : <MicOff size={17} />}{micOn ? "میکروفون روشن" : "میکروفون خاموش"}
          </button>
          <button className={cameraOn ? "call-control" : "call-control"} onClick={() => void toggleCamera()} disabled={busyControl !== null}>
            {cameraOn ? <Video size={17} /> : <VideoOff size={17} />}{cameraOn ? "دوربین روشن" : "روشن کردن دوربین"}
          </button>
          <button className={screenOn ? "call-control" : "call-control"} onClick={() => void toggleScreen()} disabled={busyControl !== null}>
            <MonitorUp size={17} />{screenOn ? "توقف اشتراک" : "اشتراک صفحه"}
          </button>
          <button className="call-control danger" onClick={() => { void roomRef.current?.disconnect(); onClose(); }}>
            <PhoneOff size={17} /> خروج از تماس
          </button>
        </div>
        <p className="call-footnote">تماس از طریق LiveKit برقرار است. شناسه اتاق را فقط با افرادی که می‌خواهی وارد شوند به اشتراک بگذار.</p>
      </>}
    </section>
  );
}
