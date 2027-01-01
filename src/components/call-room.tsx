"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera, Headphones, ImagePlus, Mic, MicOff, MonitorUp, PhoneOff, Settings, Video,
  VideoOff, LoaderCircle, ShieldCheck, Users, RefreshCw, Volume2, Wifi, X,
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<"audio" | "video" | "general">("audio");
  const [deviceLoading, setDeviceLoading] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [audioOutputs, setAudioOutputs] = useState<MediaDeviceInfo[]>([]);
  const [videoInputs, setVideoInputs] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioInput, setSelectedAudioInput] = useState("");
  const [selectedAudioOutput, setSelectedAudioOutput] = useState("");
  const [selectedVideoInput, setSelectedVideoInput] = useState("");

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
  async function openDeviceSettings() {
    setSettingsOpen(true);
    setSettingsTab("audio");
    setSettingsError("");
    const room = roomRef.current;
    if (!room) return;
    setSelectedAudioInput(room.getActiveDevice("audioinput") || "");
    setSelectedAudioOutput(room.getActiveDevice("audiooutput") || "");
    setSelectedVideoInput(room.getActiveDevice("videoinput") || "");
    setDeviceLoading(true);
    try {
      const [inputs, outputs, cameras] = await Promise.all([
        Room.getLocalDevices("audioinput", false),
        Room.getLocalDevices("audiooutput", false),
        Room.getLocalDevices("videoinput", false),
      ]);
      setAudioInputs(inputs);
      setAudioOutputs(outputs);
      setVideoInputs(cameras);
    } catch {
      setSettingsError("فهرست دستگاه‌ها دریافت نشد. مجوزهای مرورگر و اتصال دستگاه را بررسی کن.");
    } finally {
      setDeviceLoading(false);
    }
  }

  async function changeActiveDevice(kind: MediaDeviceKind, deviceId: string) {
    const room = roomRef.current;
    if (!room || !deviceId) return;
    setSettingsError("");
    try {
      const switched = await room.switchActiveDevice(kind, deviceId);
      if (!switched) throw new Error("این مرورگر امکان تغییر این دستگاه را پشتیبانی نمی‌کند.");
      if (kind === "audioinput") setSelectedAudioInput(deviceId);
      if (kind === "audiooutput") setSelectedAudioOutput(deviceId);
      if (kind === "videoinput") setSelectedVideoInput(deviceId);
    } catch (cause) {
      setSettingsError(cause instanceof Error ? cause.message : "تغییر دستگاه انجام نشد.");
    }
  }

  async function enableAudioPlayback() {
    try {
      await roomRef.current?.startAudio();
      setSettingsError("");
    } catch {
      setSettingsError("فعال‌سازی پخش صدا انجام نشد. یک بار دیگر روی صفحه بزن.");
    }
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
      <div className="call-live-header">
        <div className="call-live-title">
          <span className="mini-label">NEXUS MEET</span>
          <h1>جلسهٔ تصویری</h1>
          <p>اتاق <bdi>{roomName}</bdi> · {participantName || "مهمان"}</p>
        </div>
        <div className="call-live-header-actions">
          <span className={status === "connected" ? "badge-soft badge-ready" : "badge-soft"}>
            {status === "connected" ? <><span className="status-dot" /> متصل</> :
              status === "reconnecting" ? <><Wifi size={13} /> اتصال مجدد</> :
              status === "connecting" ? <><LoaderCircle size={13} className="spin" /> در حال اتصال</> : "قطع اتصال"}
          </span>
          <button className="call-settings-trigger" type="button" onClick={() => void openDeviceSettings()}><Settings size={16} /> تنظیمات دستگاه</button>
        </div>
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
        <div className="call-stage">
          <div className="call-videos" ref={videoRef} />
          <div className="call-stage-empty"><VideoOff size={28} /><strong>منتظر اشتراک تصویر</strong><span>با روشن‌کردن دوربین، تصویر اعضا اینجا نمایش داده می‌شود.</span></div>
        </div>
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
      {settingsOpen && <div className="call-settings-backdrop" role="presentation" onClick={() => setSettingsOpen(false)}>
        <section className="call-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="call-settings-title" onClick={(event) => event.stopPropagation()}>
          <header className="call-settings-dialog-head">
            <div><span className="mini-label">DEVICE PREFERENCES</span><h2 id="call-settings-title">تنظیمات صدا و تصویر</h2></div>
            <button type="button" aria-label="بستن تنظیمات" onClick={() => setSettingsOpen(false)}><X size={18} /></button>
          </header>
          <div className="call-settings-tabs" role="tablist" aria-label="دسته‌بندی تنظیمات دستگاه">
            <button type="button" className={settingsTab === "audio" ? "active" : ""} onClick={() => setSettingsTab("audio")}><Headphones size={15} /> صدا</button>
            <button type="button" className={settingsTab === "video" ? "active" : ""} onClick={() => setSettingsTab("video")}><Camera size={15} /> تصویر</button>
            <button type="button" className={settingsTab === "general" ? "active" : ""} onClick={() => setSettingsTab("general")}><Settings size={15} /> عمومی</button>
          </div>
          {settingsError && <div className="call-settings-error" role="alert">{settingsError}</div>}
          {deviceLoading && <div className="call-settings-loading">در حال بررسی دستگاه‌های متصل…</div>}
          {!deviceLoading && settingsTab === "audio" && <div className="call-settings-fields">
            <label><span><Mic size={15} /> میکروفون</span><select value={selectedAudioInput} onChange={(event) => void changeActiveDevice("audioinput", event.target.value)}><option value="">پیش‌فرض سیستم</option>{audioInputs.map((device, index) => <option key={device.deviceId || index} value={device.deviceId}>{device.label || `میکروفون ${index + 1}`}</option>)}</select></label>
            <label><span><Volume2 size={15} /> بلندگو</span><select value={selectedAudioOutput} onChange={(event) => void changeActiveDevice("audiooutput", event.target.value)}><option value="">پیش‌فرض سیستم</option>{audioOutputs.map((device, index) => <option key={device.deviceId || index} value={device.deviceId}>{device.label || `خروجی صدا ${index + 1}`}</option>)}</select></label>
            <button className="call-settings-test" type="button" onClick={() => void enableAudioPlayback()}>فعال‌سازی پخش صدای جلسه</button>
            <small>میکروفون هنگام ورود خاموش است و فقط با انتخاب خودت فعال می‌شود.</small>
          </div>}
          {!deviceLoading && settingsTab === "video" && <div className="call-settings-fields">
            <label><span><Camera size={15} /> دوربین</span><select value={selectedVideoInput} onChange={(event) => void changeActiveDevice("videoinput", event.target.value)}><option value="">پیش‌فرض سیستم</option>{videoInputs.map((device, index) => <option key={device.deviceId || index} value={device.deviceId}>{device.label || `دوربین ${index + 1}`}</option>)}</select></label>
            <div className="call-settings-hint"><Video size={18} /><span>برای نمایش پیش‌نمایش زنده، دوربین را از کنترل‌های جلسه روشن کن.</span></div>
          </div>}
          {!deviceLoading && settingsTab === "general" && <div className="call-settings-fields">
            <div className="call-settings-hint"><ShieldCheck size={18} /><span>دسترسی میکروفون و دوربین فقط پس از اقدام مستقیم خودت از مرورگر درخواست می‌شود.</span></div>
            <div className="call-settings-hint"><Users size={18} /><span>شناسه اتاق را فقط با افرادی که می‌خواهی وارد جلسه شوند به اشتراک بگذار.</span></div>
          </div>}
          <footer className="call-settings-dialog-footer"><button type="button" onClick={() => void openDeviceSettings()} disabled={deviceLoading}><RefreshCw size={14} /> تازه‌سازی دستگاه‌ها</button><button type="button" onClick={() => setSettingsOpen(false)}>تمام</button></footer>
        </section>
      </div>}
    </section>
  );
}
