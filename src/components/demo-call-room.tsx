"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Mic, MicOff, MonitorUp, PhoneOff, ShieldAlert, Users } from "lucide-react";

export function DemoCallRoom({ roomName, onClose }: { roomName: string; onClose: () => void }) {
  const cameraRef = useRef<HTMLVideoElement>(null);
  const screenRef = useRef<HTMLVideoElement>(null);
  const cameraStream = useRef<MediaStream | null>(null);
  const screenStream = useRef<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [error, setError] = useState("");
  const [micAvailable, setMicAvailable] = useState(false);

  useEffect(() => () => {
    cameraStream.current?.getTracks().forEach((track) => track.stop());
    screenStream.current?.getTracks().forEach((track) => track.stop());
  }, []);

  async function ensureStream(kind: "audio" | "video") {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("این مرورگر دسترسی رسانه را پشتیبانی نمی‌کند؛ از مرورگر به‌روز و HTTPS استفاده کن.");
    const stream = await navigator.mediaDevices.getUserMedia(kind === "audio" ? { audio: true, video: false } : { audio: false, video: true });
    if (!cameraStream.current) cameraStream.current = new MediaStream();
    stream.getTracks().forEach((track) => cameraStream.current?.addTrack(track));
    if (cameraRef.current && cameraStream.current) {
      cameraRef.current.srcObject = cameraStream.current;
      await cameraRef.current.play().catch(() => undefined);
    }
    return stream;
  }
  async function toggleMic() {
    try {
      const audioTracks = cameraStream.current?.getAudioTracks() || [];
      if (!micOn) {
        if (!audioTracks.length) await ensureStream("audio");
        cameraStream.current?.getAudioTracks().forEach((track) => { track.enabled = true; });
        setMicAvailable(true); setMicOn(true); setError("");
      } else {
        cameraStream.current?.getAudioTracks().forEach((track) => { track.enabled = false; });
        setMicOn(false);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "دسترسی میکروفون فعال نشد.");
    }
  }
  async function toggleCamera() {
    try {
      if (!cameraOn) {
        const videoTracks = cameraStream.current?.getVideoTracks() || [];
        if (!videoTracks.length) await ensureStream("video");
        cameraStream.current?.getVideoTracks().forEach((track) => { track.enabled = true; });
        setCameraOn(true); setError("");
      } else {
        cameraStream.current?.getVideoTracks().forEach((track) => { track.enabled = false; });
        setCameraOn(false);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "دسترسی دوربین فعال نشد.");
    }
  }
  async function toggleScreen() {
    try {
      if (!screenOn) {
        if (!navigator.mediaDevices?.getDisplayMedia) throw new Error("اشتراک صفحه در این مرورگر یا دستگاه پشتیبانی نمی‌شود.");
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
        screenStream.current = stream;
        if (screenRef.current) {
          screenRef.current.srcObject = stream;
          await screenRef.current.play().catch(() => undefined);
        }
        stream.getVideoTracks()[0]?.addEventListener("ended", () => {
          setScreenOn(false);
          screenStream.current = null;
        }, { once: true });
        setScreenOn(true); setError("");
      } else {
        screenStream.current?.getTracks().forEach((track) => track.stop());
        screenStream.current = null;
        if (screenRef.current) screenRef.current.srcObject = null;
        setScreenOn(false);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "اشتراک صفحه فعال نشد.");
    }
  }

  return (
    <section className="panel call-panel demo-call-panel">
      <div className="page-heading">
        <div><span className="mini-label">LOCAL DEVICE TEST</span><h1>آزمایش دستگاه‌ها</h1><p>اتاق <bdi>{roomName}</bdi></p></div>
        <span className="badge-soft"><span className="status-dot" /> پیش‌نمایش محلی</span>
      </div>
      <div className="notice demo-call-notice"><ShieldAlert size={16} /> این حالت فقط میکروفون، دوربین و اشتراک صفحهٔ همین دستگاه را آزمایش می‌کند؛ هیچ تماس یا اتصال به کاربر دیگری برقرار نمی‌شود.</div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="demo-preview-grid">
        <div className="demo-preview-tile">
          <video ref={cameraRef} className="demo-preview-video" muted playsInline autoPlay />
          {!cameraOn && <div className="demo-preview-placeholder"><CameraOff size={27} /><span>دوربین خاموش است</span></div>}
          <span className="demo-preview-caption">دوربین این دستگاه</span>
        </div>
        <div className="demo-preview-tile screen-tile">
          <video ref={screenRef} className="demo-preview-video" muted playsInline autoPlay />
          {!screenOn && <div className="demo-preview-placeholder"><MonitorUp size={27} /><span>اشتراک صفحه خاموش است</span></div>}
          <span className="demo-preview-caption">پیش‌نمایش صفحه</span>
        </div>
      </div>
      <div className="demo-device-status"><span><Users size={14} /> فقط همین دستگاه</span><span className={micOn ? "device-enabled" : ""}><Mic size={14} /> {micOn ? "میکروفون فعال" : "میکروفون خاموش"}</span><span>{micAvailable ? "مجوز میکروفون دریافت شد" : "میکروفون آزمایش نشده"}</span></div>
      <div className="call-controls">
        <button className="call-control" onClick={() => void toggleMic()}>{micOn ? <Mic size={17} /> : <MicOff size={17} />}{micOn ? "خاموش‌کردن میکروفون" : "آزمایش میکروفون"}</button>
        <button className="call-control" onClick={() => void toggleCamera()}>{cameraOn ? <CameraOff size={17} /> : <Camera size={17} />}{cameraOn ? "خاموش‌کردن دوربین" : "آزمایش دوربین"}</button>
        <button className="call-control" onClick={() => void toggleScreen()}><MonitorUp size={17} />{screenOn ? "توقف اشتراک صفحه" : "آزمایش اشتراک صفحه"}</button>
        <button className="call-control danger" onClick={() => { cameraStream.current?.getTracks().forEach((track) => track.stop()); screenStream.current?.getTracks().forEach((track) => track.stop()); onClose(); }}><PhoneOff size={17} /> خروج</button>
      </div>
    </section>
  );
}
