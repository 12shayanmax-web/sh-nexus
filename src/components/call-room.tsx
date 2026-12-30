"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, MonitorUp, PhoneOff, Video, VideoOff, LoaderCircle, Users } from "lucide-react";
import { Room, RoomEvent, Track, type Participant, type Track as LKTrack } from "livekit-client";

export function CallRoom({ roomName, onClose }: { roomName: string; onClose: () => void }) {
  const videoRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLDivElement>(null);
  const roomRef = useRef<Room | null>(null);
  const [status, setStatus] = useState<"connecting" | "connected" | "error">("connecting");
  const [error, setError] = useState("");
  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [count, setCount] = useState(1);

  useEffect(() => {
    let alive = true;
    const room = new Room({ adaptiveStream: true, dynacast: true });
    roomRef.current = room;

    const attachTrack = (track: LKTrack) => {
      const element = track.attach();
      if (track.kind === Track.Kind.Video) {
        element.className = "call-video";
        videoRef.current?.appendChild(element);
      } else if (track.kind === Track.Kind.Audio) {
        element.style.display = "none";
        audioRef.current?.appendChild(element);
      }
    };
    const detachTrack = (track: LKTrack) => {
      track.detach().forEach((element) => element.remove());
    };
    const onSubscribed = (track: LKTrack) => attachTrack(track);
    const onUnsubscribed = (track: LKTrack) => detachTrack(track);
    const onParticipants = () => setCount(room.remoteParticipants.size + 1);
    room.on(RoomEvent.TrackSubscribed, onSubscribed);
    room.on(RoomEvent.TrackUnsubscribed, onUnsubscribed);
    room.on(RoomEvent.ParticipantConnected, onParticipants);
    room.on(RoomEvent.ParticipantDisconnected, onParticipants);

    async function connect() {
      try {
        const response = await fetch("/api/livekit/token", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ room: roomName }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "اتصال تماس برقرار نشد.");
        await room.connect(data.url, data.token);
        if (!alive) { await room.disconnect(); return; }
        await room.localParticipant.setMicrophoneEnabled(true);
        setMicOn(true);
        room.remoteParticipants.forEach((participant: Participant) => {
          participant.trackPublications.forEach((publication) => {
            if (publication.track) attachTrack(publication.track);
          });
        });
        setCount(room.remoteParticipants.size + 1);
        setStatus("connected");
      } catch (cause) {
        if (alive) {
          setStatus("error");
          setError(cause instanceof Error ? cause.message : "سرویس تماس در دسترس نیست.");
        }
      }
    }
    void connect();

    return () => {
      alive = false;
      room.off(RoomEvent.TrackSubscribed, onSubscribed);
      room.off(RoomEvent.TrackUnsubscribed, onUnsubscribed);
      room.off(RoomEvent.ParticipantConnected, onParticipants);
      room.off(RoomEvent.ParticipantDisconnected, onParticipants);
      void room.disconnect();
      roomRef.current = null;
    };
  }, [roomName]);

  async function toggleMic() {
    const room = roomRef.current;
    if (!room) return;
    const next = !micOn;
    try {
      await room.localParticipant.setMicrophoneEnabled(next);
      setMicOn(next); setError("");
    } catch {
      setError("دسترسی میکروفون داده نشد. مجوز مرورگر و تنظیمات دستگاه را بررسی کن.");
    }
  }
  async function toggleCamera() {
    const room = roomRef.current;
    if (!room) return;
    const next = !cameraOn;
    try {
      await room.localParticipant.setCameraEnabled(next);
      setCameraOn(next); setError("");
    } catch {
      setError("دسترسی دوربین داده نشد یا این قابلیت در مرورگر پشتیبانی نمی‌شود.");
      return;
    }
    window.setTimeout(() => {
      const publication = room.localParticipant.getTrackPublication(Track.Source.Camera);
      if (next && publication?.track && videoRef.current) {
        const video = publication.track.attach();
        video.className = "call-video";
        videoRef.current.appendChild(video);
      } else if (!next && publication?.track) {
        publication.track.detach().forEach((element) => element.remove());
      }
    }, 250);
  }
  async function toggleScreen() {
    const room = roomRef.current;
    if (!room) return;
    const next = !screenOn;
    try {
      await room.localParticipant.setScreenShareEnabled(next);
      setScreenOn(next); setError("");
    } catch {
      setError("اشتراک صفحه در این مرورگر یا دستگاه در دسترس نیست.");
    }
  }

  return (
    <section className="panel call-panel">
      <div className="page-heading">
        <div><span className="mini-label">NEXUS MEET</span><h1>اتاق تماس</h1><p>اتاق <bdi>{roomName}</bdi> · ارتباط رمزگذاری‌شده در مسیر انتقال</p></div>
        <span className={status === "connected" ? "badge-soft badge-ready" : "badge-soft"}>{status === "connected" ? "متصل" : status === "connecting" ? "در حال اتصال" : "قطع اتصال"}</span>
      </div>
      {status === "connecting" && <div className="empty-state"><div className="empty-illustration"><LoaderCircle className="spin" /></div><h3>در حال اتصال به اتاق…</h3><p>درخواست دسترسی میکروفون را در مرورگر تأیید کن.</p></div>}
      {status === "error" && <div className="empty-state"><div className="empty-illustration"><VideoOff /></div><h3>اتصال برقرار نشد</h3><p>{error}</p></div>}
      {status === "connected" && <>
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="call-videos" ref={videoRef} />
        <div ref={audioRef} aria-hidden="true" />
        <div className="call-roster"><Users size={15} /> {count} نفر در اتاق</div>
        <div className="call-controls">
          <button className="call-control" onClick={() => void toggleMic()}><span>{micOn ? <Mic size={17} /> : <MicOff size={17} />}</span>{micOn ? "میکروفون روشن" : "میکروفون خاموش"}</button>
          <button className="call-control" onClick={() => void toggleCamera()}>{cameraOn ? <Video size={17} /> : <VideoOff size={17} />}{cameraOn ? "دوربین روشن" : "روشن کردن دوربین"}</button>
          <button className="call-control" onClick={() => void toggleScreen()}><MonitorUp size={17} />{screenOn ? "توقف اشتراک" : "اشتراک صفحه"}</button>
          <button className="call-control danger" onClick={() => { void roomRef.current?.disconnect(); onClose(); }}><PhoneOff size={17} /> خروج از تماس</button>
        </div>
        <p className="call-footnote">دسترسی دوربین، میکروفون و اشتراک صفحه به مجوز مرورگر و قابلیت‌های دستگاه بستگی دارد.</p>
      </>}
    </section>
  );
}
