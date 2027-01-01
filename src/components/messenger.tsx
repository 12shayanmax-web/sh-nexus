"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from "react";
import {
  ArrowLeft, Bookmark, Check, Compass, FileText, Forward, Gamepad2, Home, Info, Link2,
  Mail, Menu, MessageCircle, Mic, MoreHorizontal, Paperclip, Pencil, Phone, Pin, Reply,
  Search, Send, Settings2, Smile, Trash2, Users, Video, Volume2, VolumeX, X,
} from "lucide-react";
import Image from "next/image";
import { nexusFetch } from "@/lib/demo-api";

type Person = { id: string; username: string; displayName: string; avatarKey: string | null };
type Conversation = {
  id: string; title: string; kind: string;
  peer: { id: string; username: string; displayName: string; avatarKey: string | null } | null;
  lastMessage: string; updatedAt: string;
};
type Attachment = { name: string; type: string; size: number; data: string };
type Message = {
  id: string; content: string; created_at: string; sender_id: string;
  sender?: { username?: string; display_name?: string };
  attachment?: Attachment;
  reply_to?: { id: string; content: string; sender_name: string } | null;
  forwarded_from?: { conversation_title: string; message_id: string } | null;
  edited_at?: string;
  pinned?: boolean;
  reactions?: Record<string, string[]>;
};
type MainDestination = "home" | "friends" | "communities" | "meet" | "gaming" | "profile";
type Props = {
  user: Person;
  onNavigate: (view: MainDestination) => void;
  conversations: Conversation[];
  selectedConversation: Conversation | null;
  setSelectedConversation: (value: Conversation | null) => void;
  onRefreshConversations: () => void;
  onStartCall: (conversation: Conversation) => void;
  notice: (message: string, isError?: boolean) => void;
};
type Folder = "all" | "direct" | "group" | "channel" | "unread" | "saved";

const formatTime = (value: string) => {
  try { return new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit" }).format(new Date(value)); }
  catch { return ""; }
};
const initials = (value?: string) => (value || "N").trim().slice(0, 1).toUpperCase();
const emojis = ["👍", "❤️", "😂", "🔥", "👏", "🎮", "✨", "😮"];
const MAX_ATTACHMENT_BYTES = 900 * 1024;

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("خواندن فایل ناموفق بود."));
    reader.onerror = () => reject(new Error("خواندن فایل ناموفق بود."));
    reader.readAsDataURL(file);
  });
}

export function Messenger({
  user, onNavigate, conversations, selectedConversation, setSelectedConversation,
  onRefreshConversations, onStartCall, notice,
}: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageText, setMessageText] = useState("");
  const [chatSearch, setChatSearch] = useState("");
  const [messageSearch, setMessageSearch] = useState("");
  const [folder, setFolder] = useState<Folder>("all");
  const [busy, setBusy] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [replyTarget, setReplyTarget] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [pendingAttachment, setPendingAttachment] = useState<Attachment | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [menuMessageId, setMenuMessageId] = useState<string | null>(null);
  const [forwardMessage, setForwardMessage] = useState<Message | null>(null);
  const [forwardTargetId, setForwardTargetId] = useState("");
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatUsername, setNewChatUsername] = useState("");
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [pinnedChats, setPinnedChats] = useState<string[]>([]);
  const [mutedChats, setMutedChats] = useState<string[]>([]);
  const [unreadChats, setUnreadChats] = useState<string[]>([]);
  const [savedMessages, setSavedMessages] = useState<string[]>([]);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [mobileBackVisible, setMobileBackVisible] = useState(false);
  const [appMenuOpen, setAppMenuOpen] = useState(false);
  const messageScrollRef = useRef<HTMLDivElement>(null);
  const messageInputRef = useRef<HTMLTextAreaElement>(null);
  const draftConversationRef = useRef("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<BlobPart[]>([]);
  const recordingTimerRef = useRef<number | null>(null);

  const selectedId = selectedConversation?.id || "";

  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        setPinnedChats(JSON.parse(localStorage.getItem("nexus.chat.pinned") || "[]"));
        setMutedChats(JSON.parse(localStorage.getItem("nexus.chat.muted") || "[]"));
        setUnreadChats(JSON.parse(localStorage.getItem("nexus.chat.unread") || "[]"));
        setSavedMessages(JSON.parse(localStorage.getItem("nexus.chat.saved") || "[]"));
      } catch { /* Ignore invalid local preferences. */ }
    });
  }, []);

  useEffect(() => { try { localStorage.setItem("nexus.chat.pinned", JSON.stringify(pinnedChats)); } catch { /* Storage unavailable. */ } }, [pinnedChats]);
  useEffect(() => { try { localStorage.setItem("nexus.chat.muted", JSON.stringify(mutedChats)); } catch { /* Storage unavailable. */ } }, [mutedChats]);
  useEffect(() => { try { localStorage.setItem("nexus.chat.unread", JSON.stringify(unreadChats)); } catch { /* Storage unavailable. */ } }, [unreadChats]);
  useEffect(() => { try { localStorage.setItem("nexus.chat.saved", JSON.stringify(savedMessages)); } catch { /* Storage unavailable. */ } }, [savedMessages]);

  useEffect(() => {
    let active = true;
    if (!selectedId) {
      Promise.resolve().then(() => { if (active) setMessages([]); });
      return () => { active = false; };
    }
    const load = async () => {
      try {
        const response = await nexusFetch("/api/conversations/" + encodeURIComponent(selectedId) + "/messages", { cache: "no-store" });
        const data = await response.json();
        if (active && response.ok) setMessages(data.messages || []);
      } catch { /* The current list remains visible during a temporary network issue. */ }
    };
    void load();
    const interval = window.setInterval(() => { void load(); }, 7000);
    return () => { active = false; window.clearInterval(interval); };
  }, [selectedId]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      if (selectedId) {
        setUnreadChats((current) => current.filter((id) => id !== selectedId));
        draftConversationRef.current = selectedId;
        try { setMessageText(localStorage.getItem("nexus.chat.draft." + selectedId) || ""); } catch { setMessageText(""); }
        setReplyTarget(null);
        setEditingMessage(null);
        setPendingAttachment(null);
        setMobileBackVisible(true);
      } else {
        draftConversationRef.current = "";
        setMobileBackVisible(false);
        setMessageText("");
      }
    });
    return () => { active = false; };
  }, [selectedId]);

  useEffect(() => {
    if (!selectedId || draftConversationRef.current !== selectedId) return;
    try { localStorage.setItem("nexus.chat.draft." + selectedId, messageText); } catch { /* Draft remains in memory. */ }
  }, [selectedId, messageText]);

  useEffect(() => {
    const node = messageScrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, selectedId]);

  useEffect(() => () => {
    if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current);
    recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const filteredConversations = useMemo(() => {
    const query = chatSearch.trim().toLocaleLowerCase();
    return conversations
      .filter((conversation) => {
        const typeMatch = folder === "all" ||
          (folder === "direct" && conversation.kind !== "group" && conversation.kind !== "channel") ||
          (folder === "group" && conversation.kind === "group") ||
          (folder === "channel" && conversation.kind === "channel") ||
          (folder === "unread" && unreadChats.includes(conversation.id)) ||
          (folder === "saved" && savedMessages.some((key) => key.startsWith(conversation.id + ":")));
        const searchMatch = !query || conversation.title.toLocaleLowerCase().includes(query) ||
          conversation.peer?.username.toLocaleLowerCase().includes(query);
        return typeMatch && searchMatch;
      })
      .sort((a, b) => Number(pinnedChats.includes(b.id)) - Number(pinnedChats.includes(a.id)) ||
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [conversations, folder, chatSearch, unreadChats, pinnedChats, savedMessages]);

  const visibleMessages = useMemo(() => {
    const query = messageSearch.trim().toLocaleLowerCase();
    return messages.filter((message) => !query ||
      message.content.toLocaleLowerCase().includes(query) ||
      message.attachment?.name.toLocaleLowerCase().includes(query));
  }, [messages, messageSearch]);

  const pinnedMessage = messages.find((message) => message.pinned);
  const savedCount = messages.filter((message) => savedMessages.includes(selectedId + ":" + message.id)).length;
  const profileName = selectedConversation?.peer?.displayName || selectedConversation?.title || "";

  async function sendMessage(event?: FormEvent) {
    event?.preventDefault();
    if (!selectedConversation || busy || (!messageText.trim() && !pendingAttachment)) return;
    const content = messageText.trim();
    setBusy(true);
    const payload: Record<string, unknown> = { content, attachment: pendingAttachment };
    if (replyTarget) payload.replyTo = replyTarget.id;
    if (editingMessage) {
      try {
        const response = await nexusFetch("/api/conversations/" + selectedId + "/messages/" + editingMessage.id, {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "edit", content }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "ویرایش پیام انجام نشد.");
        setMessages((current) => current.map((item) => item.id === editingMessage.id ? data.message : item));
        setEditingMessage(null); setMessageText(""); notice("پیام ویرایش شد.");
      } catch (error) { notice(error instanceof Error ? error.message : "ویرایش پیام انجام نشد.", true); }
      finally { setBusy(false); }
      return;
    }
    if (replyTarget) payload.replyTo = replyTarget.id;
    try {
      const response = await nexusFetch("/api/conversations/" + selectedId + "/messages", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ارسال پیام انجام نشد.");
      setMessages((current) => [...current, data.message]);
      setMessageText(""); setPendingAttachment(null); setReplyTarget(null);
      try { localStorage.removeItem("nexus.chat.draft." + selectedId); } catch { /* Ignore unavailable storage. */ }
      onRefreshConversations();
    } catch (error) { notice(error instanceof Error ? error.message : "ارسال پیام انجام نشد.", true); }
    finally { setBusy(false); }
  }

  function onMessageKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendMessage(); }
  }

  async function attachFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_ATTACHMENT_BYTES) {
      notice("در نسخهٔ آزمایشی، حجم هر پیوست باید کمتر از ۹۰۰ کیلوبایت باشد.", true);
      return;
    }
    try {
      const data = await readFile(file);
      setPendingAttachment({ name: file.name, type: file.type || "application/octet-stream", size: file.size, data });
    } catch (error) { notice(error instanceof Error ? error.message : "خواندن فایل ناموفق بود.", true); }
  }

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia || !("MediaRecorder" in window)) {
      notice("ضبط صدا در این مرورگر پشتیبانی نمی‌شود.", true);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingStreamRef.current = stream;
      recordingChunksRef.current = [];
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm";
      const recorder = new MediaRecorder(stream, { mimeType: mime });
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => { if (event.data.size) recordingChunksRef.current.push(event.data); };
      recorder.onstop = async () => {
        const blob = new Blob(recordingChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
        recordingStreamRef.current = null;
        if (blob.size > MAX_ATTACHMENT_BYTES) { notice("فایل صوتی بزرگ‌تر از حد مجاز است.", true); return; }
        try {
          const data = await readFile(new File([blob], "voice-message.webm", { type: blob.type }));
          setPendingAttachment({ name: "پیام صوتی.webm", type: blob.type || "audio/webm", size: blob.size, data });
        } catch { notice("آماده‌سازی پیام صوتی ناموفق بود.", true); }
      };
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      recordingTimerRef.current = window.setInterval(() => setRecordSeconds((value) => value + 1), 1000);
    } catch { notice("دسترسی میکروفون داده نشد. اجازهٔ میکروفون مرورگر را بررسی کن.", true); }
  }

  function stopRecording() {
    if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current);
    recordingTimerRef.current = null;
    setRecording(false);
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  async function messageAction(message: Message, action: "pin" | "delete" | "react", value?: string) {
    if (!selectedConversation) return;
    if (action === "delete" && !window.confirm("این پیام حذف شود؟")) return;
    try {
      const response = await nexusFetch("/api/conversations/" + selectedId + "/messages/" + message.id, {
        method: action === "delete" ? "DELETE" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: action === "delete" ? undefined : JSON.stringify({ action, emoji: value }),
      });
      const data = response.status === 204 ? {} : await response.json();
      if (!response.ok) throw new Error(data.error || "عملیات انجام نشد.");
      if (action === "delete") setMessages((current) => current.filter((item) => item.id !== message.id));
      else setMessages((current) => current.map((item) => item.id === message.id ? data.message : item));
      onRefreshConversations();
      setMenuMessageId(null);
    } catch (error) { notice(error instanceof Error ? error.message : "عملیات انجام نشد.", true); }
  }

  async function forwardSelected() {
    if (!forwardMessage || !forwardTargetId) return;
    const target = conversations.find((item) => item.id === forwardTargetId);
    if (!target) return;
    try {
      const response = await nexusFetch("/api/conversations/" + target.id + "/messages", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: forwardMessage.content,
          attachment: forwardMessage.attachment || null,
          forwardedFrom: { conversationTitle: selectedConversation?.title || "گفت‌وگو", messageId: forwardMessage.id },
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "فوروارد پیام انجام نشد.");
      setForwardMessage(null); setForwardTargetId("");
      onRefreshConversations(); notice("پیام فوروارد شد.");
    } catch (error) { notice(error instanceof Error ? error.message : "فوروارد پیام انجام نشد.", true); }
  }

  async function createDirectChat(event: FormEvent) {
    event.preventDefault();
    const username = newChatUsername.trim().replace(/^@/, "").toLowerCase();
    if (!username) return;
    setBusy(true);
    try {
      const response = await nexusFetch("/api/conversations", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ساخت گفت‌وگو انجام نشد.");
      await onRefreshConversations();
      const refreshed = await nexusFetch("/api/conversations", { cache: "no-store" }).then((item) => item.json());
      const found = (refreshed.conversations || []).find((item: Conversation) => item.id === data.conversationId);
      if (found) setSelectedConversation(found);
      setNewChatUsername(""); setNewChatOpen(false); notice("گفت‌وگو باز شد.");
    } catch (error) { notice(error instanceof Error ? error.message : "ساخت گفت‌وگو انجام نشد.", true); }
    finally { setBusy(false); }
  }

  function toggleChatFlag(list: string[], setList: (value: string[]) => void, id: string) {
    setList(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  }

  const renderAttachment = (attachment: Attachment) => {
    if (attachment.type.startsWith("image/")) return <a className="messenger-attachment image" href={attachment.data} target="_blank" rel="noreferrer"><Image src={attachment.data} alt={attachment.name} width={720} height={480} unoptimized /><span>{attachment.name}</span></a>;
    if (attachment.type.startsWith("video/")) return <video className="messenger-video" controls preload="metadata" src={attachment.data} />;
    if (attachment.type.startsWith("audio/")) return <audio className="messenger-audio" controls preload="metadata" src={attachment.data} />;
    return <a className="messenger-file" href={attachment.data} download={attachment.name}><FileText size={20} /><span>{attachment.name}</span><small>{Math.max(1, Math.round(attachment.size / 1024))} KB</small></a>;
  };

  return (
    <section className="messenger-shell">
      <aside className={"messenger-list" + (mobileBackVisible ? " messenger-list-mobile-hidden" : "")}>
        <div className="messenger-list-header">
          <div className="messenger-brand-row">
            <div className="messenger-brand-copy"><span className="mini-label">NEXUS MESSENGER</span><h2>گفت‌وگوها</h2></div>
            <button className="messenger-round-button" type="button" title="گفت‌وگوی جدید" onClick={() => setNewChatOpen(true)}><MessageCircle size={18} /></button>
            <button className="messenger-round-button messenger-menu-button" type="button" title="منوی NEXUS" aria-label="باز کردن منوی NEXUS" aria-expanded={appMenuOpen} onClick={() => setAppMenuOpen((value) => !value)}><Menu size={19} /></button>
          </div>
          <label className="messenger-search"><Search size={16} /><input value={chatSearch} onChange={(event) => setChatSearch(event.target.value)} placeholder="جست‌وجوی مخاطب یا گروه" /></label>
          <div className="messenger-folders" role="tablist" aria-label="دسته‌بندی گفتگوها">
            {([{ id: "all", label: "همه" }, { id: "direct", label: "شخصی" }, { id: "group", label: "گروه‌ها" }, { id: "channel", label: "کانال‌ها" }, { id: "unread", label: "خوانده‌نشده" }, { id: "saved", label: "ذخیره‌ها" }] as { id: Folder; label: string }[]).map((item) =>
              <button key={item.id} type="button" className={folder === item.id ? "active" : ""} onClick={() => setFolder(item.id)}>{item.label}</button>)}
          </div>
          <div className="messenger-list-tools">
            <button type="button" onClick={() => setNewChatOpen(true)}><MessageCircle size={14} /> گفت‌وگوی جدید</button>
            <button type="button" onClick={() => setNewGroupOpen(true)}><Link2 size={14} /> درخواست گروه</button>
          </div>
        </div>
        <div className="messenger-conversation-list">
          {filteredConversations.length ? filteredConversations.map((item) => (
            <div className={"messenger-conversation-row" + (selectedId === item.id ? " selected" : "")} key={item.id}>
              <button className="messenger-conversation-button" type="button" onClick={() => setSelectedConversation(item)}>
                <span className="messenger-avatar">{initials(item.title)}</span>
                <span className="messenger-conversation-copy"><strong>{item.title}</strong><small>{item.lastMessage || "هنوز پیامی ارسال نشده"}</small></span>
                <span className="messenger-conversation-meta"><small>{formatTime(item.updatedAt)}</small>{unreadChats.includes(item.id) ? <i className="messenger-unread-dot" /> : null}{mutedChats.includes(item.id) ? <VolumeX size={13} /> : null}{pinnedChats.includes(item.id) ? <Pin size={12} /> : null}</span>
              </button>
              <div className="messenger-row-actions">
                <button className="messenger-row-menu" type="button" title={pinnedChats.includes(item.id) ? "برداشتن سنجاق" : "سنجاق گفتگو"} aria-label={pinnedChats.includes(item.id) ? "برداشتن سنجاق گفتگو" : "سنجاق گفتگو"} onClick={() => toggleChatFlag(pinnedChats, setPinnedChats, item.id)}><Pin size={13} /></button>
                <button className="messenger-row-menu" type="button" title={unreadChats.includes(item.id) ? "علامت‌گذاری به‌عنوان خوانده‌شده" : "علامت‌گذاری به‌عنوان خوانده‌نشده"} aria-label="تغییر وضعیت خوانده‌شدن" onClick={() => toggleChatFlag(unreadChats, setUnreadChats, item.id)}><Mail size={13} /></button>
              </div>
            </div>
          )) : <div className="messenger-empty-list"><MessageCircle size={28} /><strong>گفت‌وگویی پیدا نشد</strong><span>با یکی از دوستانت گفت‌وگوی تازه‌ای شروع کن.</span></div>}
        </div>
        <div className="messenger-list-footer"><span className="messenger-avatar small">{initials(user.displayName)}</span><span><strong>{user.displayName}</strong><small>@{user.username}</small></span><button type="button" title="بی‌صدا / باصدا کردن گفت‌وگو" disabled={!selectedConversation} onClick={() => selectedConversation && toggleChatFlag(mutedChats, setMutedChats, selectedId)}>{selectedConversation && mutedChats.includes(selectedId) ? <VolumeX size={16} /> : <Volume2 size={16} />}</button></div>
      </aside>

      {appMenuOpen ? <div className="messenger-app-menu-layer">
        <button className="messenger-nav-backdrop" type="button" aria-label="بستن منوی NEXUS" onClick={() => setAppMenuOpen(false)} />
        <nav className="messenger-nav-menu" aria-label="ناوبری NEXUS">
          <div className="messenger-nav-menu-head"><span className="messenger-nav-logo">N</span><span><strong>NEXUS</strong><small>فضای ارتباطی تو</small></span><button type="button" aria-label="بستن منو" onClick={() => setAppMenuOpen(false)}><X size={17} /></button></div>
          <button type="button" onClick={() => { setAppMenuOpen(false); onNavigate("home"); }}><Home size={17} /> خانه</button>
          <button type="button" onClick={() => { setAppMenuOpen(false); onNavigate("friends"); }}><Users size={17} /> دوستان</button>
          <button type="button" onClick={() => { setAppMenuOpen(false); onNavigate("communities"); }}><Compass size={17} /> کامیونیتی‌ها</button>
          <button type="button" onClick={() => { setAppMenuOpen(false); onNavigate("meet"); }}><Video size={17} /> NEXUS Meet</button>
          <button type="button" onClick={() => { setAppMenuOpen(false); onNavigate("gaming"); }}><Gamepad2 size={17} /> Gaming Hub</button>
          <button type="button" onClick={() => { setAppMenuOpen(false); onNavigate("profile"); }}><Settings2 size={17} /> تنظیمات و حساب</button>
        </nav>
      </div> : null}

      <main className={"messenger-chat" + (!mobileBackVisible ? " messenger-chat-mobile-hidden" : "")}>
        {selectedConversation ? <>
          <header className="messenger-chat-header">
            <button className="messenger-round-button messenger-back" type="button" onClick={() => setSelectedConversation(null)} aria-label="بازگشت به فهرست"><ArrowLeft size={17} /></button>
            <button className="messenger-profile-button" type="button" onClick={() => setInfoOpen(true)}>
              <span className="messenger-avatar">{initials(selectedConversation.title)}</span>
              <span><strong>{selectedConversation.title}</strong><small>{selectedConversation.kind === "group" ? "گروه NEXUS" : selectedConversation.peer ? "@" + selectedConversation.peer.username : "گفت‌وگوی NEXUS"}</small></span>
            </button>
            <div className="messenger-header-actions">
              <button className="messenger-round-button" title="جست‌وجو در پیام‌ها" onClick={() => setMessageSearch((current) => current ? "" : " ")}><Search size={17} /></button>
              <button className="messenger-round-button" title="تماس صوتی و تصویری" onClick={() => onStartCall(selectedConversation)}><Phone size={17} /></button>
              <button className="messenger-round-button" title="اطلاعات گفتگو" onClick={() => setInfoOpen(true)}><Info size={17} /></button>
              <button className="messenger-round-button" title="گزینه‌های بیشتر" onClick={() => toggleChatFlag(mutedChats, setMutedChats, selectedId)}>{mutedChats.includes(selectedId) ? <VolumeX size={17} /> : <MoreHorizontal size={17} />}</button>
            </div>
          </header>
          {messageSearch !== "" && <div className="messenger-message-search"><Search size={15} /><input autoFocus value={messageSearch.trim()} onChange={(event) => setMessageSearch(event.target.value)} placeholder="جست‌وجو در پیام‌های همین گفتگو" /><button type="button" onClick={() => setMessageSearch("")}><X size={15} /></button></div>}
          {pinnedMessage && <button className="messenger-pinned-banner" type="button" onClick={() => document.getElementById("message-" + pinnedMessage.id)?.scrollIntoView({ behavior: "smooth", block: "center" })}><Pin size={14} /><span><strong>پیام سنجاق‌شده</strong><small>{pinnedMessage.content || pinnedMessage.attachment?.name}</small></span><X size={14} onClick={(event) => { event.stopPropagation(); void messageAction(pinnedMessage, "pin"); }} /></button>}
          <div className="messenger-message-scroll" ref={messageScrollRef}>
            {loadingMessages && !messages.length ? <div className="messenger-loading">در حال دریافت پیام‌ها…</div> : null}
            {!visibleMessages.length && !loadingMessages ? <div className="messenger-empty-chat"><span className="messenger-empty-symbol"><MessageCircle size={30} /></span><strong>{messageSearch ? "پیامی با این عبارت پیدا نشد" : "هنوز گفت‌وگویی شروع نشده"}</strong><small>{messageSearch ? "عبارت دیگری را جست‌وجو کن." : "اولین پیام را بفرست و گفت‌وگو را شروع کن."}</small></div> : null}
            {visibleMessages.map((message) => {
              const mine = message.sender_id === user.id;
              const reply = message.reply_to;
              return <article id={"message-" + message.id} className={"messenger-message" + (mine ? " mine" : "")} key={message.id}>
                {selectedConversation.kind === "group" && !mine ? <small className="messenger-sender-name">{message.sender?.display_name || "عضو"}</small> : null}
                <div className="messenger-bubble">
                  {message.forwarded_from ? <div className="messenger-forward-label"><Forward size={12} /> فورواردشده از {message.forwarded_from.conversation_title}</div> : null}
                  {reply ? <button type="button" className="messenger-reply-preview" onClick={() => document.getElementById("message-" + reply.id)?.scrollIntoView({ behavior: "smooth", block: "center" })}><strong>{reply.sender_name}</strong><span>{reply.content}</span></button> : null}
                  {message.content ? <p>{message.content}</p> : null}
                  {message.attachment ? renderAttachment(message.attachment) : null}
                  <div className="messenger-bubble-footer"><small>{formatTime(message.created_at)}{message.edited_at ? " · ویرایش‌شده" : ""}</small>{mine ? <span title="در این مرورگر ثبت شد"><Check size={13} /></span> : null}</div>
                  <div className="messenger-reactions">
                    {Object.entries(message.reactions || {}).filter(([, ids]) => ids.length).map(([emoji, ids]) => <button type="button" key={emoji} className={ids.includes(user.id) ? "active" : ""} onClick={() => void messageAction(message, "react", emoji)}>{emoji} <small>{ids.length}</small></button>)}
                  </div>
                </div>
                <div className="messenger-message-tools">
                  <button type="button" title="واکنش" onClick={() => setMenuMessageId(menuMessageId === message.id ? null : message.id)}><Smile size={14} /></button>
                  <button type="button" title="گزینه‌های پیام" onClick={() => setMenuMessageId(menuMessageId === message.id ? null : message.id)}><MoreHorizontal size={14} /></button>
                  {menuMessageId === message.id ? <div className="messenger-message-menu">
                    <button type="button" onClick={() => { setReplyTarget(message); setEditingMessage(null); setMenuMessageId(null); messageInputRef.current?.focus(); }}><Reply size={14} /> پاسخ</button>
                    <button type="button" onClick={() => { setForwardMessage(message); setMenuMessageId(null); }}><Forward size={14} /> فوروارد</button>
                    <button type="button" onClick={() => void messageAction(message, "pin")}><Pin size={14} /> {message.pinned ? "برداشتن سنجاق" : "سنجاق پیام"}</button>
                    <button type="button" onClick={() => toggleChatFlag(savedMessages, setSavedMessages, selectedId + ":" + message.id)}><Bookmark size={14} /> {savedMessages.includes(selectedId + ":" + message.id) ? "حذف از ذخیره‌ها" : "ذخیره پیام"}</button>
                    {mine ? <button type="button" onClick={() => { setEditingMessage(message); setMessageText(message.content); setPendingAttachment(null); setReplyTarget(null); setMenuMessageId(null); messageInputRef.current?.focus(); }}><Pencil size={14} /> ویرایش</button> : null}
                    {mine ? <button className="danger" type="button" onClick={() => void messageAction(message, "delete")}><Trash2 size={14} /> حذف</button> : null}
                    <div className="messenger-quick-reactions">{emojis.slice(0, 6).map((emoji) => <button type="button" key={emoji} onClick={() => void messageAction(message, "react", emoji)}>{emoji}</button>)}</div>
                  </div> : null}
                </div>
              </article>;
            })}
          </div>
          {replyTarget ? <div className="messenger-compose-context"><Reply size={14} /><span><strong>پاسخ به {replyTarget.sender?.display_name || "پیام"}</strong><small>{replyTarget.content || replyTarget.attachment?.name}</small></span><button type="button" onClick={() => setReplyTarget(null)}><X size={14} /></button></div> : null}
          {editingMessage ? <div className="messenger-compose-context"><Pencil size={14} /><span><strong>ویرایش پیام</strong><small>متن جدید را وارد کن.</small></span><button type="button" onClick={() => { setEditingMessage(null); setMessageText(""); }}><X size={14} /></button></div> : null}
          {pendingAttachment ? <div className="messenger-attachment-preview"><Paperclip size={15} /><span>{pendingAttachment.name}</span><small>{Math.max(1, Math.round(pendingAttachment.size / 1024))} KB</small><button type="button" onClick={() => setPendingAttachment(null)}><X size={14} /></button></div> : null}
          <form className="messenger-composer" onSubmit={sendMessage}>
            <input ref={fileInputRef} type="file" hidden accept="image/*,video/*,audio/*,.pdf,.txt,.doc,.docx,.zip" onChange={(event) => void attachFile(event)} />
            <button className="messenger-compose-button" type="button" title="پیوست فایل" onClick={() => fileInputRef.current?.click()} disabled={busy}><Paperclip size={19} /></button>
            <div className="messenger-input-wrap">
              <textarea ref={messageInputRef} className="messenger-textarea" value={messageText} onChange={(event) => { setMessageText(event.target.value); event.target.style.height = "auto"; event.target.style.height = Math.min(event.target.scrollHeight, 140) + "px"; }} onKeyDown={onMessageKeyDown} rows={1} maxLength={4000} placeholder="پیام بنویس…" aria-label="متن پیام" />
              <button className="messenger-compose-button" type="button" title="ایموجی" onClick={() => setEmojiOpen((value) => !value)}><Smile size={18} /></button>
              {emojiOpen ? <div className="messenger-emoji-picker">{emojis.map((emoji) => <button type="button" key={emoji} onClick={() => { setMessageText((value) => value + emoji); setEmojiOpen(false); messageInputRef.current?.focus(); }}>{emoji}</button>)}</div> : null}
            </div>
            {!messageText.trim() && !pendingAttachment && !editingMessage
              ? <button className={"messenger-send-button record" + (recording ? " recording" : "")} type="button" title={recording ? "پایان ضبط" : "ضبط پیام صوتی"} onClick={() => recording ? stopRecording() : void startRecording()}><Mic size={18} />{recording ? <small>{recordSeconds}s</small> : null}</button>
              : <button className="messenger-send-button" type="submit" disabled={busy}><Send size={17} /></button>}
          </form>
          <div className="messenger-composer-hint">{recording ? "در حال ضبط پیام صوتی؛ برای پایان ضبط روی میکروفون بزن." : "Enter برای ارسال · Shift + Enter برای خط جدید"}</div>
        </> : <div className="messenger-welcome"><span className="messenger-welcome-icon"><MessageCircle size={38} /></span><h2>به پیام‌رسان NEXUS خوش آمدی</h2><p>برای دیدن پیام‌ها یک گفتگو انتخاب کن یا گفت‌وگوی تازه‌ای بساز.</p><button type="button" onClick={() => setNewChatOpen(true)}><MessageCircle size={16} /> شروع گفت‌وگوی جدید</button></div>}
      </main>

      {newChatOpen ? <div className="messenger-modal-backdrop" role="presentation" onClick={() => setNewChatOpen(false)}><section className="messenger-modal" role="dialog" aria-modal="true" aria-labelledby="new-chat-title" onClick={(event) => event.stopPropagation()}><button className="messenger-modal-close" type="button" onClick={() => setNewChatOpen(false)}><X size={17} /></button><span className="mini-label">NEW CONVERSATION</span><h3 id="new-chat-title">شروع گفت‌وگوی خصوصی</h3><p>نام کاربری دوستت را وارد کن. در حالت آزمایشی باید درخواست دوستی او قبلاً پذیرفته شده باشد.</p><form onSubmit={(event) => void createDirectChat(event)}><input className="text-input" autoFocus value={newChatUsername} onChange={(event) => setNewChatUsername(event.target.value)} placeholder="@username" /><button className="primary-button" type="submit" disabled={busy || !newChatUsername.trim()}><MessageCircle size={15} /> باز کردن گفتگو</button></form></section></div> : null}

      {newGroupOpen ? <div className="messenger-modal-backdrop" role="presentation" onClick={() => setNewGroupOpen(false)}><section className="messenger-modal" role="dialog" aria-modal="true" aria-labelledby="new-group-title" onClick={(event) => event.stopPropagation()}><button className="messenger-modal-close" type="button" onClick={() => setNewGroupOpen(false)}><X size={17} /></button><span className="mini-label">GROUP REQUEST</span><h3 id="new-group-title">درخواست ساخت گروه</h3><p>در نسخه فعلی حساب‌ها و گفتگوها فقط روی همین مرورگر ذخیره می‌شوند. ثبت درخواست و تأیید مدیر به سرویس مشترک سمت سرور و پنل مدیریت نیاز دارد؛ بنابراین هنوز درخواست واقعی ارسال نمی‌شود.</p><button className="primary-button" type="button" onClick={() => { setNewGroupOpen(false); notice("برای فعال‌شدن درخواست گروه و تأیید مدیر، ابتدا باید دیتابیس مشترک و پنل مدیریت اضافه شود.", true); }}>متوجه شدم</button></section></div> : null}

      {forwardMessage ? <div className="messenger-modal-backdrop" role="presentation" onClick={() => setForwardMessage(null)}><section className="messenger-modal" role="dialog" aria-modal="true" aria-labelledby="forward-title" onClick={(event) => event.stopPropagation()}><button className="messenger-modal-close" type="button" onClick={() => setForwardMessage(null)}><X size={17} /></button><span className="mini-label">FORWARD MESSAGE</span><h3 id="forward-title">فوروارد پیام</h3><p>{forwardMessage.content || forwardMessage.attachment?.name}</p><select className="text-input" value={forwardTargetId} onChange={(event) => setForwardTargetId(event.target.value)}><option value="">انتخاب گفت‌وگو</option>{conversations.filter((item) => item.id !== selectedId).map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}</select><button className="primary-button" type="button" disabled={!forwardTargetId} onClick={() => void forwardSelected()}><Forward size={15} /> ارسال به گفت‌وگو</button></section></div> : null}

      {infoOpen && selectedConversation ? <div className="messenger-modal-backdrop" role="presentation" onClick={() => setInfoOpen(false)}><section className="messenger-modal messenger-profile-modal" role="dialog" aria-modal="true" aria-labelledby="chat-info-title" onClick={(event) => event.stopPropagation()}><button className="messenger-modal-close" type="button" onClick={() => setInfoOpen(false)}><X size={17} /></button><span className="messenger-avatar large">{initials(profileName)}</span><h3 id="chat-info-title">{profileName}</h3><p>{selectedConversation.peer ? "@" + selectedConversation.peer.username : "گفت‌وگوی NEXUS"}</p><div className="messenger-profile-actions"><button type="button" onClick={() => { onStartCall(selectedConversation); setInfoOpen(false); }}><Phone size={15} /> تماس</button><button type="button" onClick={() => toggleChatFlag(mutedChats, setMutedChats, selectedId)}>{mutedChats.includes(selectedId) ? <Volume2 size={15} /> : <VolumeX size={15} />}{mutedChats.includes(selectedId) ? "فعال‌کردن صدا" : "بی‌صدا کردن"}</button></div><div className="messenger-shared-counts"><div><strong>{messages.filter((item) => item.attachment?.type.startsWith("image/")).length}</strong><small>تصاویر</small></div><div><strong>{messages.filter((item) => item.attachment && !item.attachment.type.startsWith("image/")).length}</strong><small>فایل‌ها</small></div><div><strong>{savedCount}</strong><small>ذخیره‌شده</small></div></div><div className="messenger-shared-list">{messages.filter((item) => item.attachment).map((item) => <div key={item.id}>{item.attachment ? renderAttachment(item.attachment) : null}</div>)}</div></section></div> : null}
    </section>
  );
}
