"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ImagePlus, Mic, MicOff, MonitorUp, PhoneOff, Video, VideoOff,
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
  const imageInputRef = useRef<HTMLInputElement>(null);
  const imageTrackRef = useRef<MediaStreamTrack | null>(null);
  const imageStreamRef = useRef<MediaStream | null>(null);
  const roomRef = useRef<Room | null>(null);
  const [status, setStatus] = useState<CallStatus>("connecting");
  const [error, setError] = useState("");
  const [micOn, setMicOn] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [imageOn, setImageOn] = useState(false);
  const [count, setCount] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [busyControl, setBusyControl] = useState<"mic" | "camera" | "screen" | "image" | null>(null);

  const attachTrack = useCallback((track: LKTrack) => {
    const container = track.kind === Track.Kind.Video ? videoRef.current : audioRef.current;
    if (!container) return;
    const element = track.attach();
    if (track.kind === Track.Kind.Video) {
      element.className = "call-video";
    } else {
      element.style.display = "none";
    }
    if (!container.contains(element)) container.appendChild(element);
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
      if (publication.track?.kind === Track.Kind.Video) attachTrack(publication.track);
    };
    const onLocalUnpublished = (publication: { track?: LKTrack | null; source?: Track.Source }) => {
      if (publication.track?.kind === Track.Kind.Video) detachTrack(publication.track);
      if (publication.source === Track.Source.ScreenShare) { setScreenOn(false); setImageOn(false); }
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
        setImageOn(false);
        imageStreamRef.current?.getTracks().forEach((track) => track.stop());
        imageTrackRef.current = null;
        imageStreamRef.current = null;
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

        // The microphone stays off until the user turns it on from the call controls.
        setMicOn(false);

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
        void room.disconnect();
      }
    }

    void connect();

    return () => {
      alive = false;
      room.removeAllListeners();
      void room.disconnect();
      roomRef.current = null;
      imageStreamRef.current?.getTracks().forEach((track) => track.stop());
      imageTrackRef.current = null;
      imageStreamRef.current = null;
      setMicOn(false);
      setCameraOn(false);
      setScreenOn(false);
      setImageOn(false);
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
      setError("");
    } catch {
      setError("دسترسی دوربین فعال نشد. مجوز مرورگر و تنظیمات دستگاه را بررسی کن.");
    } finally { setBusyControl(null); }
  }

  async function toggleScreen() {
    const room = roomRef.current;
    if (!room || status !== "connected" || busyControl || imageOn) return;
    const next = !screenOn;
    setBusyControl("screen");
    try {
      await room.localParticipant.setScreenShareEnabled(next);
      setScreenOn(next);
      setError("");
    } catch {
      setError("اشتراک صفحه در این مرورگر یا دستگاه پشتیبانی نمی‌شود یا لغو شده است.");
    } finally { setBusyControl(null); }
  }

  async function shareImage(file: File) {
    const room = roomRef.current;
    if (!room || status !== "connected" || busyControl || screenOn) return;
    if (!file.type.startsWith("image/")) {
      setError("فقط فایل تصویری قابل اشتراک‌گذاری است.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError("حجم تصویر باید کمتر از ۸ مگابایت باشد.");
      return;
    }

    setBusyControl("image");
    try {
      if (typeof createImageBitmap !== "function") {
        throw new Error("مرورگر این دستگاه از اشتراک مستقیم تصویر پشتیبانی نمی‌کند.");
      }
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1920 / bitmap.width, 1080 / bitmap.height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context || typeof canvas.captureStream !== "function") {
        bitmap.close();
        throw new Error("امکان آماده‌سازی تصویر در این مرورگر وجود ندارد.");
      }
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();

      const stream = canvas.captureStream(8);
      const track = stream.getVideoTracks()[0];
      if (!track) {
        stream.getTracks().forEach((item) => item.stop());
        throw new Error("ساخت جریان تصویر ناموفق بود.");
      }

      imageStreamRef.current = stream;
      imageTrackRef.current = track;
      await room.localParticipant.publishTrack(track, {
        name: `NEXUS image ${file.name.slice(0, 48)}`,
        source: Track.Source.ScreenShare,
      });
      if (roomRef.current !== room) {
        await room.localParticipant.unpublishTrack(track);
        stream.getTracks().forEach((item) => item.stop());
        return;
      }
      setImageOn(true);
      setError("");
    } catch (cause) {
      imageTrackRef.current = null;
      imageStreamRef.current?.getTracks().forEach((track) => track.stop());
      imageStreamRef.current = null;
      setImageOn(false);
      setError(cause instanceof Error ? cause.message : "اشتراک تصویر انجام نشد.");
    } finally {
      if (roomRef.current === room) setBusyControl(null);
    }
  }

  async function stopImageShare() {
    const room = roomRef.current;
    const track = imageTrackRef.current;
    if (!room || !track || busyControl) return;
    setBusyControl("image");
    try {
      await room.localParticipant.unpublishTrack(track);
    } catch {
      setError("توقف اشتراک تصویر کامل نشد؛ با خروج از اتاق جریان تصویر هم متوقف می‌شود.");
    } finally {
      track.stop();
      imageStreamRef.current?.getTracks().forEach((item) => item.stop());
      imageTrackRef.current = null;
      imageStreamRef.current = null;
      setImageOn(false);
      if (roomRef.current === room) setBusyControl(null);
    }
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
        <p>در حال آماده‌سازی ارتباط؛ میکروفون پس از ورود خاموش می‌ماند.</p>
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
        <input ref={imageInputRef} type="file" accept="image/*" hidden onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void shareImage(file); event.currentTarget.value = ""; }} />
        <div className="call-roster"><Users size={15} /> {count} نفر در اتاق</div>
        <div className="call-controls">
          <button className={micOn ? "call-control" : "call-control danger"} onClick={() => void toggleMic()} disabled={busyControl !== null}>
            {micOn ? <Mic size={17} /> : <MicOff size={17} />}{micOn ? "میکروفون روشن" : "میکروفون خاموش"}
          </button>
          <button className={cameraOn ? "call-control" : "call-control"} onClick={() => void toggleCamera()} disabled={busyControl !== null}>
            {cameraOn ? <Video size={17} /> : <VideoOff size={17} />}{cameraOn ? "دوربین روشن" : "روشن کردن دوربین"}
          </button>
          <button className={screenOn ? "call-control" : "call-control"} onClick={() => void toggleScreen()} disabled={busyControl !== null || imageOn}>
            <MonitorUp size={17} />{screenOn ? "توقف اشتراک" : "اشتراک صفحه"}
          </button>
          <button className="call-control" onClick={() => imageOn ? void stopImageShare() : imageInputRef.current?.click()} disabled={busyControl !== null || screenOn}>
            <ImagePlus size={17} />{imageOn ? "توقف اشتراک تصویر" : "اشتراک تصویر"}
          </button>
          <button className="call-control danger" onClick={() => { void roomRef.current?.disconnect(); onClose(); }}>
            <PhoneOff size={17} /> خروج از تماس
          </button>
        </div>
        <p className="call-footnote">میکروفون در شروع خاموش است. برای نمایش تصویر ثابت، «اشتراک تصویر» را بزن؛ برای اشتراک زنده دسکتاپ از «اشتراک صفحه» استفاده کن.</p>
      </>}
    </section>
  );
}
