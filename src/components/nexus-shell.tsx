"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  ArrowLeft, Bell, Check, CheckCircle2, Clock3, Compass, FlaskConical, Gamepad2, Headphones,
  LayoutDashboard, LoaderCircle, LogOut, MessageCircle, Moon, Newspaper,
  Plus, Search, Send, Settings2, Sparkles, Sun, Users, UsersRound, Video, type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { CallRoom } from "@/components/call-room";
import { nexusFetch } from "@/lib/demo-api";
import { isDemoMode, clearDemoData } from "@/lib/demo-store";

type View = "home" | "messages" | "friends" | "communities" | "meet" | "gaming" | "profile";
type User = { id: string; username: string; displayName: string; avatarKey: string | null };
type Conversation = {
  id: string; title: string; kind: string; peer: { id: string; username: string; displayName: string; avatarKey: string | null } | null;
  lastMessage: string; updatedAt: string;
};
type Message = { id: string; content: string; created_at: string; sender_id: string; sender?: { username?: string; display_name?: string } };
type ProfileMini = { id: string; username: string; display_name: string; avatar_key: string | null };
type Friendship = { id: string; status: "pending" | "accepted" | "blocked"; requester_id: string; addressee_id: string; requester: ProfileMini | null; addressee: ProfileMini | null };
type Party = { id: string; game_title: string; game_category?: string; note: string; creator: { username: string; display_name: string } | null; members: { user_id: string; is_ready: boolean; profile: { username: string; display_name: string } | null }[] };
type Community = { id: string; name: string; description: string; role: string; inviteCode: string | null; createdAt?: string };
type Channel = { id: string; name: string; kind: "text" | "voice" | "video" | "gaming"; position: number };
type ChannelMessage = { id: string; content: string; created_at: string; sender_id: string; sender?: { username?: string; display_name?: string } };

const navItems: { id: View; label: string; icon: LucideIcon; section: string }[] = [
  { id: "home", label: "خانه", icon: LayoutDashboard, section: "MAIN" },
  { id: "messages", label: "پیام‌ها", icon: MessageCircle, section: "MAIN" },
  { id: "friends", label: "دوستان", icon: Users, section: "MAIN" },
  { id: "communities", label: "کامیونیتی‌ها", icon: Compass, section: "EXPLORE" },
  { id: "meet", label: "NEXUS Meet", icon: Video, section: "EXPLORE" },
  { id: "gaming", label: "Gaming Hub", icon: Gamepad2, section: "EXPLORE" },
];
const viewTitles: Record<View, string> = {
  home: "خانه", messages: "پیام‌ها", friends: "دوستان", communities: "کامیونیتی‌ها",
  meet: "NEXUS Meet", gaming: "Gaming Hub", profile: "حساب کاربری",
};
const initials = (name?: string) => (name || "N").trim().slice(0, 1).toUpperCase();
const clock = (value: string) => {
  try { return new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit" }).format(new Date(value)); }
  catch { return ""; }
};

export function NexusShell() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeView, setActiveView] = useState<View>("home");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [friends, setFriends] = useState<Friendship[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [messageText, setMessageText] = useState("");
  const [friendUsername, setFriendUsername] = useState("");
  const [newChatUsername, setNewChatUsername] = useState("");
  const [gameTitle, setGameTitle] = useState("");
  const [gameNote, setGameNote] = useState("");
  const [gameCategory, setGameCategory] = useState("co-op");
  const [partyFilter, setPartyFilter] = useState("all");
  const [parties, setParties] = useState<Party[]>([]);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [selectedCommunity, setSelectedCommunity] = useState<Community | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState("");
  const [channelMessages, setChannelMessages] = useState<ChannelMessage[]>([]);
  const [communityName, setCommunityName] = useState("");
  const [communityDescription, setCommunityDescription] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [newChannelName, setNewChannelName] = useState("");
  const [channelText, setChannelText] = useState("");
  const [roomName, setRoomName] = useState("");
  const [activeRoom, setActiveRoom] = useState("");
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [chatSearch, setChatSearch] = useState("");
  const [chatFilter, setChatFilter] = useState<"all" | "direct" | "group">("all");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [demoMode, setDemoMode] = useState(false);

  const notice = useCallback((message: string, isError = false) => {
    if (isError) { setError(message); setToast(""); }
    else { setToast(message); setError(""); }
    window.setTimeout(() => { setToast(""); setError(""); }, 4500);
  }, []);

  const loadConversations = useCallback(async () => {
    const response = await nexusFetch("/api/conversations", { cache: "no-store" });
    if (response.ok) {
      const data = await response.json();
      setConversations(data.conversations || []);
      setSelectedConversation((current) => current ? (data.conversations || []).find((item: Conversation) => item.id === current.id) || current : null);
    }
  }, []);

  const loadFriends = useCallback(async () => {
    const response = await nexusFetch("/api/friends", { cache: "no-store" });
    if (response.ok) { const data = await response.json(); setFriends(data.friendships || []); }
  }, []);

  const loadParties = useCallback(async () => {
    const response = await nexusFetch("/api/gaming/parties", { cache: "no-store" });
    if (response.ok) { const data = await response.json(); setParties(data.parties || []); }
  }, []);

  const loadCommunities = useCallback(async () => {
    const response = await nexusFetch("/api/communities", { cache: "no-store" });
    if (response.ok) {
      const data = await response.json();
      const next: Community[] = data.communities || [];
      setCommunities(next);
      setSelectedCommunity((current) => current ? next.find((item) => item.id === current.id) || current : next[0] || null);
    }
  }, []);

  const loadChannels = useCallback(async (communityId: string) => {
    const response = await nexusFetch(`/api/communities/${communityId}/channels`, { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    const next: Channel[] = data.channels || [];
    setChannels(next);
    setSelectedChannelId((current) => current && next.some((item) => item.id === current) ? current : next[0]?.id || "");
  }, []);

  const loadChannelMessages = useCallback(async (channelId: string) => {
    const response = await nexusFetch(`/api/channels/${channelId}/messages`, { cache: "no-store" });
    if (response.ok) { const data = await response.json(); setChannelMessages(data.messages || []); }
  }, []);

  useEffect(() => {
    let active = true;
    nexusFetch("/api/auth/me", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) { router.replace("/login"); return null; }
      return response.json();
    }).then((data) => {
      if (active && data?.user) { setUser(data.user); setDemoMode(isDemoMode()); }
    }).catch(() => { if (active) router.replace("/login"); })
      .finally(() => { if (active) setAuthLoading(false); });
    return () => { active = false; };
  }, [router]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      const saved = window.localStorage.getItem("nexus.theme");
      if (active && (saved === "light" || saved === "dark")) setTheme(saved);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { window.localStorage.setItem("nexus.theme", theme); } catch { /* storage may be unavailable */ }
  }, [theme]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      void loadConversations(); void loadFriends(); void loadParties(); void loadCommunities();
    });
    return () => { active = false; };
  }, [user, loadConversations, loadFriends, loadParties, loadCommunities]);

  useEffect(() => {
    if (activeView !== "messages" || !selectedConversation) return;
    let active = true;
    const load = async () => {
      const response = await nexusFetch(`/api/conversations/${selectedConversation.id}/messages`, { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      if (active) setMessages(data.messages || []);
    };
    void load();
    const timer = window.setInterval(() => { void load(); }, 6000);
    return () => { active = false; window.clearInterval(timer); };
  }, [activeView, selectedConversation]);

  useEffect(() => {
    if (!selectedCommunity || activeView !== "communities") return;
    let active = true;
    const timer = window.setTimeout(() => { if (active) void loadChannels(selectedCommunity.id); }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [selectedCommunity, activeView, loadChannels]);

  useEffect(() => {
    if (activeView !== "communities" || !selectedChannelId) return;
    let active = true;
    const load = async () => { if (active) await loadChannelMessages(selectedChannelId); };
    void load();
    const timer = window.setInterval(() => { void load(); }, 6000);
    return () => { active = false; window.clearInterval(timer); };
  }, [activeView, selectedChannelId, loadChannelMessages]);

  const filteredConversations = useMemo(() => conversations.filter((item) => {
    const matchesSearch = item.title.toLowerCase().includes(chatSearch.toLowerCase()) ||
      item.peer?.username.toLowerCase().includes(chatSearch.toLowerCase());
    const matchesType = chatFilter === "all" || (chatFilter === "group" ? item.kind === "group" : item.kind !== "group");
    return matchesSearch && matchesType;
  }), [conversations, chatSearch, chatFilter]);

  const acceptedFriends = friends.filter((item) => item.status === "accepted");
  const incomingRequests = friends.filter((item) => item.status === "pending" && item.addressee_id === user?.id);
  const visibleParties = parties.filter((party) => partyFilter === "all" || party.game_category === partyFilter);

  function changeView(view: View) {
    setActiveView(view); setError(""); setToast("");
    if (view !== "meet") setActiveRoom("");
  }

  async function sendMessage(event?: FormEvent) {
    event?.preventDefault();
    if (!selectedConversation || !messageText.trim() || busy) return;
    const content = messageText.trim();
    setBusy(true);
    try {
      const response = await nexusFetch(`/api/conversations/${selectedConversation.id}/messages`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content }),
      });
      const data = await response.json();
      if (!response.ok) { notice(data.error || "ارسال پیام انجام نشد.", true); return; }
      setMessageText("");
      setMessages((current) => [...current, data.message]);
      void loadConversations();
    } catch { notice("ارتباط با سرور برقرار نشد.", true); }
    finally { setBusy(false); }
  }

  function onMessageKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendMessage(); }
  }

  async function addFriend(event: FormEvent) {
    event.preventDefault(); if (!friendUsername.trim() || busy) return;
    setBusy(true);
    try {
      const response = await nexusFetch("/api/friends", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: friendUsername }) });
      const data = await response.json();
      if (!response.ok) { notice(data.error || "درخواست ثبت نشد.", true); return; }
      setFriendUsername(""); notice("درخواست دوستی فرستاده شد."); void loadFriends();
    } catch { notice("ارتباط با سرور برقرار نشد.", true); }
    finally { setBusy(false); }
  }

  async function acceptFriend(id: string) {
    const response = await nexusFetch("/api/friends", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "accept", friendshipId: id }) });
    const data = await response.json();
    if (!response.ok) { notice(data.error || "پذیرفتن درخواست انجام نشد.", true); return; }
    notice("درخواست پذیرفته شد."); void loadFriends();
  }

  async function startConversation(username: string) {
    setBusy(true);
    try {
      const usernames = username.split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
      if (usernames.length > 1) {
        notice("ساخت گروه تا زمان اتصال پایگاه‌داده مشترک و فعال‌شدن تأیید مدیر در دسترس نیست.", true);
        return;
      }
      const payload = { username: usernames[0] };
      const response = await nexusFetch("/api/conversations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) { notice(data.error || "ساخت گفت‌وگو انجام نشد.", true); return; }
      await loadConversations();
      const refreshed = await nexusFetch("/api/conversations", { cache: "no-store" }).then((r) => r.json());
      const found = (refreshed.conversations || []).find((item: Conversation) => item.id === data.conversationId);
      if (found) setSelectedConversation(found);
      setNewChatUsername(""); setActiveView("messages"); notice("گفت‌وگو آماده است.");
    } catch { notice("ارتباط با سرور برقرار نشد.", true); }
    finally { setBusy(false); }
  }

  async function createParty(event: FormEvent) {
    event.preventDefault(); if (!gameTitle.trim() || busy) return;
    setBusy(true);
    try {
      const response = await nexusFetch("/api/gaming/parties", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ gameTitle, note: gameNote, category: gameCategory }) });
      const data = await response.json();
      if (!response.ok) { notice(data.error || "ساخت گروه بازی انجام نشد.", true); return; }
      setGameTitle(""); setGameNote(""); setGameCategory("co-op"); notice("گروه بازی ساخته شد."); void loadParties();
    } catch { notice("ارتباط با سرور برقرار نشد.", true); }
    finally { setBusy(false); }
  }

  async function joinParty(partyId: string) {
    const response = await nexusFetch(`/api/gaming/parties/${partyId}/join`, { method: "POST" });
    const data = await response.json();
    if (!response.ok) { notice(data.error || "پیوستن انجام نشد.", true); return; }
    notice("به گروه پیوستی."); void loadParties();
  }

  async function readyParty(partyId: string) {
    const response = await nexusFetch(`/api/gaming/parties/${partyId}/ready`, { method: "POST" });
    const data = await response.json();
    if (!response.ok) { notice(data.error || "تغییر وضعیت انجام نشد.", true); return; }
    notice(data.isReady ? "وضعیتت آماده ثبت شد." : "وضعیت آماده خاموش شد."); void loadParties();
  }

  async function createCommunity(event: FormEvent) {
    event.preventDefault(); if (!communityName.trim() || busy) return;
    setBusy(true);
    try {
      const response = await nexusFetch("/api/communities", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", name: communityName, description: communityDescription }) });
      const data = await response.json();
      if (!response.ok) { notice(data.error || "ساخت کامیونیتی انجام نشد.", true); return; }
      setCommunityName(""); setCommunityDescription(""); setSelectedCommunity(data.community);
      await loadCommunities(); notice("کامیونیتی ساخته شد.");
    } catch { notice("ارتباط با سرور برقرار نشد.", true); }
    finally { setBusy(false); }
  }

  async function joinCommunity(event: FormEvent) {
    event.preventDefault(); if (!inviteCode.trim() || busy) return;
    setBusy(true);
    try {
      const response = await nexusFetch("/api/communities", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "join", inviteCode }) });
      const data = await response.json();
      if (!response.ok) { notice(data.error || "پیوستن انجام نشد.", true); return; }
      const list = await nexusFetch("/api/communities", { cache: "no-store" }).then((r) => r.json());
      setCommunities(list.communities || []);
      setSelectedCommunity((list.communities || []).find((item: Community) => item.id === data.communityId) || null);
      setInviteCode(""); notice("به کامیونیتی پیوستی.");
    } catch { notice("ارتباط با سرور برقرار نشد.", true); }
    finally { setBusy(false); }
  }

  async function createChannel(event: FormEvent) {
    event.preventDefault(); if (!selectedCommunity || !newChannelName.trim() || busy) return;
    setBusy(true);
    try {
      const response = await nexusFetch(`/api/communities/${selectedCommunity.id}/channels`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newChannelName, kind: "text" }),
      });
      const data = await response.json();
      if (!response.ok) { notice(data.error || "ساخت کانال انجام نشد.", true); return; }
      setNewChannelName(""); await loadChannels(selectedCommunity.id); setSelectedChannelId(data.channel.id); notice("کانال ساخته شد.");
    } catch { notice("ارتباط با سرور برقرار نشد.", true); }
    finally { setBusy(false); }
  }

  async function sendChannelMessage(event: FormEvent) {
    event.preventDefault(); if (!selectedChannelId || !channelText.trim() || busy) return;
    setBusy(true);
    try {
      const response = await nexusFetch(`/api/channels/${selectedChannelId}/messages`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: channelText }),
      });
      const data = await response.json();
      if (!response.ok) { notice(data.error || "ارسال پیام انجام نشد.", true); return; }
      setChannelText(""); setChannelMessages((current) => [...current, data.message]);
    } catch { notice("ارتباط با سرور برقرار نشد.", true); }
    finally { setBusy(false); }
  }

  async function logout() {
    await nexusFetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    router.replace("/login"); router.refresh();
  }

  if (authLoading || !user) return <div className="loading-screen"><div className="loading-brand"><span className="brand-mark">N</span><strong>NEXUS<span className="brand-dot">.</span></strong><p>به پلتفرم قدرتمند نکسوس خوش آمدید</p><small>ساخته شده توسط شایان</small><i className="loading-progress" /></div></div>;

  const renderHome = () => (
    <>
      <section className="hero-card">
        <div className="hero-copy">
          <span className="mini-label">NEXUS · YOUR COMMUNITY</span>
          <h2>بازی بهتره، وقتی با همیم.</h2>
          <p>با دوستات گفتگو کن، وارد دورهمی صوتی شو و گروه بازی خودت رو بساز؛ بدون شلوغی اضافه.</p>
          <div className="hero-buttons">
            <button className="primary-button small" onClick={() => changeView("meet")}><Headphones size={16} /> شروع دورهمی</button>
            <button className="secondary-button" onClick={() => changeView("messages")}><MessageCircle size={16} /> پیام‌ها</button>
          </div>
        </div>
        <div className="hero-orb" aria-hidden="true" />
      </section>
      <div className="section-row"><h3>فضای خودت رو انتخاب کن</h3><small>چه کاری می‌خوای انجام بدی؟</small></div>
      <div className="quick-grid">
        <button className="quick-card" onClick={() => changeView("messages")}><span className="quick-icon"><MessageCircle /></span><strong>گفت‌وگو</strong><p>چت خصوصی با دوستان</p></button>
        <button className="quick-card" onClick={() => changeView("communities")}><span className="quick-icon"><Compass /></span><strong>کامیونیتی‌ها</strong><p>فضاهای اختصاصی برای جمع‌ها</p></button>
        <button className="quick-card" onClick={() => changeView("gaming")}><span className="quick-icon"><Gamepad2 /></span><strong>Gaming Hub</strong><p>ساخت گروه و هماهنگی بازی</p></button>
        <button className="quick-card" onClick={() => changeView("friends")}><span className="quick-icon"><Users /></span><strong>دوستان</strong><p>مدیریت ارتباط‌ها و دعوت‌ها</p></button>
      </div>
      <section className="panel news-panel">
        <div className="news-panel-head"><div><span className="mini-label">NEXUS NEWS</span><h3>خبرها و به‌روزرسانی‌ها</h3><p>تغییرات و قابلیت‌های تازه NEXUS را اینجا دنبال کن.</p></div><span className="news-mark"><Newspaper size={20} /></span></div>
        <div className="news-list">
          <article className="news-item"><span className="news-date">۱۱ دی ۱۴۰۵</span><div><strong>بازطراحی تجربه NEXUS</strong><p>رابط کاربری منظم‌تر، رنگ‌های تازه و چیدمان ساده‌تر بخش‌های اصلی.</p></div></article>
          <article className="news-item"><span className="news-date">در حال توسعه</span><div><strong>تماس زنده و اشتراک تصویر</strong><p>اتصال LiveKit برای تماس صوتی و تصویری و نمایش تصویر در اتاق Meet در حال تکمیل است.</p></div></article>
          <article className="news-item"><span className="news-date">در برنامه توسعه</span><div><strong>پیام‌رسان و گروه‌های مدیریتی</strong><p>ذخیره‌سازی مشترک، درخواست ساخت گروه و تأیید مدیر از مراحل بعدی توسعه هستند.</p></div></article>
        </div>
      </section>
    </>
  );
  const renderMessages = () => (
    <>
      <div className="page-heading"><div><span className="mini-label">MESSAGES</span><h1>پیام‌ها</h1><p>گفت‌وگوهای خصوصی تو، در یک جای مرتب.</p></div><form className="inline-form" onSubmit={(e) => { e.preventDefault(); void startConversation(newChatUsername); }}><input className="text-input" value={newChatUsername} onChange={(e) => setNewChatUsername(e.target.value.toLowerCase())} placeholder="نام کاربری برای گفت‌وگوی خصوصی" aria-label="نام کاربری برای گفت‌وگوی خصوصی" /><button className="primary-button small" type="submit" disabled={busy || !newChatUsername.trim()}><Plus size={15} /> گفت‌وگوی جدید</button></form></div>
      <section className="panel chat-layout">
        <div className={selectedConversation ? "chat-list mobile-hidden" : "chat-list"}>
          <div className="chat-list-head"><strong>گفت‌وگوها</strong><p>{conversations.length} گفت‌وگوی فعال</p><div className="search-box chat-search"><Search size={15} /><input value={chatSearch} onChange={(e) => setChatSearch(e.target.value)} placeholder="جست‌وجو در فهرست" /></div></div>
          <div className="chat-filter-tabs" role="tablist" aria-label="فیلتر گفت‌وگوها">
            <button type="button" className={chatFilter === "all" ? "active" : ""} aria-pressed={chatFilter === "all"} onClick={() => setChatFilter("all")}>همه</button>
            <button type="button" className={chatFilter === "direct" ? "active" : ""} aria-pressed={chatFilter === "direct"} onClick={() => setChatFilter("direct")}>شخصی</button>
            <button type="button" className={chatFilter === "group" ? "active" : ""} aria-pressed={chatFilter === "group"} onClick={() => setChatFilter("group")}>گروهی</button>
          </div>
          {filteredConversations.length ? filteredConversations.map((item) => <button key={item.id} className={`conversation-item ${selectedConversation?.id === item.id ? "selected" : ""}`} onClick={() => { setMessages([]); setSelectedConversation(item); }}><span className="avatar">{initials(item.title)}</span><span className="conversation-meta"><strong>{item.title}</strong><p>{item.lastMessage || "هنوز پیامی ارسال نشده"}</p></span><small className="conversation-time">{clock(item.updatedAt)}</small></button>) : <div className="empty-state"><div><div className="empty-illustration"><MessageCircle /></div><h3>گفت‌وگویی پیدا نشد</h3><p>با نام کاربری دوستت یک گفت‌وگوی جدید بساز.</p></div></div>}
        </div>
        <div className={selectedConversation ? "chat-window" : "chat-window mobile-hidden"}>
          {selectedConversation ? <>
            <header className="chat-window-head"><button className="icon-button mobile-back" onClick={() => setSelectedConversation(null)} aria-label="بازگشت"><ArrowLeft size={17} /></button><span className="avatar">{initials(selectedConversation.title)}</span><div><strong>{selectedConversation.title}</strong><small>{selectedConversation.kind === "group" ? "گفت‌وگوی گروهی" : selectedConversation.peer ? `@${selectedConversation.peer.username}` : "گفت‌وگوی خصوصی"}</small></div><button className="icon-button chat-call-button" onClick={() => { const room = `chat-${selectedConversation.id.slice(0, 12)}`; setRoomName(room); setActiveRoom(room); changeView("meet"); }} aria-label="شروع تماس"><Video size={17} /></button></header>
            <div className="message-scroll">
              {messages.length ? messages.map((message) => <div className={`message-bubble ${message.sender_id === user.id ? "mine" : ""}`} key={message.id}>{message.content}<small>{clock(message.created_at)}</small></div>) : <div className="empty-state"><div><div className="empty-illustration"><MessageCircle /></div><h3>شروع یک گفت‌وگوی تازه</h3><p>اولین پیام رو بفرست.</p></div></div>}
            </div>
            <form className="message-composer" onSubmit={sendMessage}><textarea className="message-input" value={messageText} onChange={(e) => setMessageText(e.target.value)} onKeyDown={onMessageKeyDown} rows={1} maxLength={4000} placeholder="پیامت رو بنویس…" aria-label="متن پیام" /><button className="send-button" disabled={busy || !messageText.trim()} type="submit" aria-label="ارسال پیام">{busy ? <LoaderCircle size={17} className="spin" /> : <Send size={17} />}</button></form>
          </> : <div className="empty-state"><div><div className="empty-illustration"><MessageCircle /></div><h3>یک گفت‌وگو انتخاب کن</h3><p>یا با واردکردن نام کاربری یکی از دوستان، گفت‌وگوی تازه‌ای بساز.</p></div></div>}
        </div>
      </section>
    </>
  );

  const renderFriends = () => (
    <>
      <div className="page-heading"><div><span className="mini-label">YOUR PEOPLE</span><h1>دوستان</h1><p>ارتباط‌های خودت رو مدیریت کن و برای گفت‌وگو دعوت بفرست.</p></div><form className="inline-form" onSubmit={addFriend}><input className="text-input" value={friendUsername} onChange={(e) => setFriendUsername(e.target.value.toLowerCase())} placeholder="@username" aria-label="نام کاربری برای افزودن" /><button className="primary-button small" type="submit" disabled={busy || !friendUsername.trim()}><Plus size={15} /> افزودن دوست</button></form></div>
      {incomingRequests.length > 0 && <><div className="section-row"><h3>درخواست‌های دریافتی</h3><span className="badge-soft">{incomingRequests.length} درخواست</span></div><div className="list-stack">{incomingRequests.map((item) => { const person = item.requester; return <div className="friend-row" key={item.id}><span className="avatar">{initials(person?.display_name)}</span><div className="friend-copy"><strong>{person?.display_name || "کاربر NEXUS"}</strong><small>@{person?.username}</small></div><button className="secondary-button" onClick={() => void acceptFriend(item.id)}><Check size={15} /> پذیرش</button></div>; })}</div></>}
      <div className="section-row"><h3>فهرست دوستان</h3><small>{acceptedFriends.length} نفر</small></div>{demoMode && <div className="demo-hint">برای آزمایش درخواست دوستی، نام‌های نمونهٔ <bdi>mika</bdi> یا <bdi>daniyal</bdi> را وارد کن. درخواست ورودی نمونه از <bdi>nika</bdi> آماده است.</div>}
      {acceptedFriends.length ? <div className="list-stack">{acceptedFriends.map((item) => { const person = item.requester_id === user.id ? item.addressee : item.requester; return <div className="friend-row" key={item.id}><span className="avatar">{initials(person?.display_name)}</span><div className="friend-copy"><strong>{person?.display_name || "کاربر NEXUS"}</strong><small>@{person?.username}</small></div><span className="badge-soft badge-ready"><CheckCircle2 size={12} /> دوست</span><button className="icon-button" aria-label="شروع گفت‌وگو" onClick={() => person && void startConversation(person.username)}><MessageCircle size={16} /></button></div>; })}</div> : <div className="panel empty-state"><div><div className="empty-illustration"><Users /></div><h3>هنوز دوستی اضافه نکردی</h3><p>نام کاربری دوستت رو وارد کن تا درخواست ارتباط براش ارسال بشه.</p></div></div>}
    </>
  );

  const renderCommunities = () => (
    <>
      <div className="page-heading"><div><span className="mini-label">COMMUNITIES</span><h1>کامیونیتی‌ها</h1><p>فضای اختصاصی خودت رو بساز، با کد دعوت دوستات رو اضافه کن و داخل کانال‌ها حرف بزن.</p></div></div>
      <div className="community-actions">
        <form className="panel community-action-card" onSubmit={createCommunity}>
          <div className="section-row"><div><h3>ساخت کامیونیتی</h3><small>یک فضای تازه برای جمع خودت بساز.</small></div><Plus size={17} color="#8bcaff" /></div>
          <input className="text-input" value={communityName} onChange={(e) => setCommunityName(e.target.value)} placeholder="نام کامیونیتی" maxLength={60} required />
          <input className="text-input" value={communityDescription} onChange={(e) => setCommunityDescription(e.target.value)} placeholder="توضیح کوتاه (اختیاری)" maxLength={240} />
          <button className="primary-button small" type="submit" disabled={busy}>ساخت فضای جدید</button>
        </form>
        <form className="panel community-action-card" onSubmit={joinCommunity}>
          <div className="section-row"><div><h3>ورود با کد دعوت</h3><small>کدی که مدیر کامیونیتی فرستاده وارد کن.</small></div><UsersRound size={17} color="#8bcaff" /></div>
          <input className="text-input invite-input" value={inviteCode} onChange={(e) => setInviteCode(e.target.value.toLowerCase().replace(/[^a-f0-9]/g, "").slice(0,16))} placeholder="کد دعوت ۱۶ رقمی" maxLength={16} required />
          <button className="secondary-button" type="submit" disabled={busy || inviteCode.length !== 16}>پیوستن به کامیونیتی</button>
        </form>
      </div>
      <div className="community-workspace">
        <aside className="panel community-list">
          <div className="community-list-head"><strong>فضاهای من</strong><span className="badge-soft">{communities.length}</span></div>
          {communities.length ? communities.map((item) => <button key={item.id} className={`community-list-item ${selectedCommunity?.id === item.id ? "selected" : ""}`} onClick={() => setSelectedCommunity(item)}><span className="community-monogram">{initials(item.name)}</span><span><strong>{item.name}</strong><small>{item.role === "owner" ? "مدیر" : "عضو"}</small></span></button>) : <div className="community-list-empty">هنوز عضو کامیونیتی‌ای نیستی.</div>}
        </aside>
        <section className="panel community-detail">
          {selectedCommunity ? <>
            <div className="community-detail-head"><div><span className="mini-label">COMMUNITY SPACE</span><h2>{selectedCommunity.name}</h2><p>{selectedCommunity.description || "فضای خصوصی اعضا"}</p></div><span className="badge-soft">{selectedCommunity.role === "owner" ? "مدیر" : "عضو"}</span></div>
            {selectedCommunity.inviteCode && <div className="invite-code-row"><span>کد دعوت اعضا</span><code>{selectedCommunity.inviteCode}</code><button className="secondary-button" onClick={async () => { try { await navigator.clipboard.writeText(selectedCommunity.inviteCode || ""); notice("کد دعوت کپی شد."); } catch { notice("کپی خودکار ممکن نیست؛ کد را دستی انتخاب و کپی کن.", true); } }}>کپی کد</button></div>}
            <div className="community-channel-layout">
              <div className="channel-list"><div className="channel-list-title">کانال‌ها</div>{channels.map((channel) => <button key={channel.id} className={selectedChannelId === channel.id ? "channel-item active" : "channel-item"} onClick={() => setSelectedChannelId(channel.id)}><span>{channel.kind === "text" ? "#" : channel.kind === "voice" ? "◖" : "◇"}</span>{channel.name}</button>)}
                {selectedCommunity.role === "owner" || selectedCommunity.role === "admin" ? <form className="new-channel-form" onSubmit={createChannel}><input className="text-input" value={newChannelName} onChange={(e) => setNewChannelName(e.target.value)} placeholder="کانال جدید" maxLength={50} /><button className="icon-button" type="submit" aria-label="ساخت کانال"><Plus size={15} /></button></form> : null}
              </div>
              <div className="channel-content">
                {channels.find((channel) => channel.id === selectedChannelId)?.kind === "text" ? <>
                  <div className="channel-title"><strong># {channels.find((channel) => channel.id === selectedChannelId)?.name}</strong><small>پیام‌های این کانال فقط برای اعضاست.</small></div>
                  <div className="channel-message-list">{channelMessages.length ? channelMessages.map((message) => <div className="channel-message" key={message.id}><span className="channel-message-avatar">{initials(message.sender?.display_name)}</span><div><strong>{message.sender?.display_name || "عضو"}</strong><p>{message.content}</p><small>{clock(message.created_at)}</small></div></div>) : <div className="channel-empty">هنوز پیامی در این کانال نیست. شروع‌کننده تو باش.</div>}</div>
                  <form className="channel-composer" onSubmit={sendChannelMessage}><input className="text-input" value={channelText} onChange={(e) => setChannelText(e.target.value)} placeholder="پیام در کانال…" maxLength={4000} /><button className="send-button" type="submit" disabled={busy || !channelText.trim()} aria-label="ارسال پیام"><Send size={16} /></button></form>
                </> : <div className="channel-empty large"><Headphones size={22} /><strong>کانال صوتی</strong><span>برای تماس صوتی این کانال، از NEXUS Meet و شناسهٔ اتاق مشترک استفاده کن.</span><button className="secondary-button" onClick={() => { const room = `community-${selectedCommunity.id.slice(0, 12)}`; setRoomName(room); setActiveRoom(room); changeView("meet"); }}>ورود به اتاق صوتی</button></div>}
              </div>
            </div>
          </> : <div className="empty-state"><div><div className="empty-illustration"><Compass /></div><h3>یک کامیونیتی انتخاب کن</h3><p>از فهرست سمت راست انتخاب کن یا یک فضای تازه بساز.</p></div></div>}
        </section>
      </div>
    </>
  );

  const renderMeet = () => (
    <>
      <div className="page-heading"><div><span className="mini-label">VOICE · VIDEO · SCREEN</span><h1>NEXUS Meet</h1><p>فضای صوتی و تصویری زنده برای دورهمی با دوستان.</p></div></div>
      {activeRoom ? <CallRoom roomName={activeRoom} participantName={user.displayName} onClose={() => setActiveRoom("")} /> : <section className="panel call-panel">
        <div className="call-hero-icon"><Video size={26} /></div><h2>یک اتاق بساز یا به اتاقی بپیوند</h2><p>شناسهٔ اتاق رو با دوستانت به اشتراک بذار. همه باید از همین شناسه استفاده کنن.</p>
        <form className="call-join-form" onSubmit={(e) => { e.preventDefault(); if (/^[a-zA-Z0-9_-]{3,64}$/.test(roomName.trim())) setActiveRoom(roomName.trim()); else notice("شناسه اتاق باید ۳ تا ۶۴ نویسه انگلیسی، عدد یا خط تیره باشد.", true); }}>
          <input className="text-input" value={roomName} onChange={(e) => setRoomName(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ""))} placeholder="مثلاً friends-room-01" aria-label="شناسه اتاق تماس" minLength={3} maxLength={64} />
          <button className="primary-button" type="submit"><Video size={16} /> ورود به اتاق</button>
        </form>
        <div className="notice meet-note"><ShieldCheckIcon /> تماس زنده از LiveKit استفاده می‌کند. هر کسی که شناسه اتاق را داشته باشد می‌تواند به آن بپیوندد؛ شناسه را فقط با افراد مورداعتماد به اشتراک بگذار.</div>
      </section>}
    </>
  );

  const renderGaming = () => (
    <>
      <section className="gaming-hero">
        <div className="gaming-hero-copy">
          <span className="mini-label">NEXUS PARTY FINDER</span>
          <h1>هم‌تیمی بعدی‌ات رو پیدا کن</h1>
          <p>برای بازی گروه بساز، دورهمی‌های باز رو ببین و با یک کلیک وارد جمع دوستانت شو.</p>
          <div className="gaming-hero-stats"><span><strong>{parties.length}</strong> گروه باز</span><span><strong>{parties.reduce((sum, party) => sum + (party.members?.length || 0), 0)}</strong> بازیکن در گروه‌ها</span></div>
        </div>
        <div className="gaming-hero-art" aria-hidden="true"><span className="gaming-orbit orbit-one" /><span className="gaming-orbit orbit-two" /><Gamepad2 size={62} /></div>
      </section>
      <section className="panel gaming-create">
        <div className="section-row"><div><h3>ساخت گروه بازی</h3><small>بازی و سبک دلخواهت رو انتخاب کن تا بقیه راحت‌تر پیدات کنن.</small></div><span className="badge-soft"><Gamepad2 size={12} /> PARTY</span></div>
        <form className="gaming-form" onSubmit={createParty}>
          <input className="text-input" value={gameTitle} onChange={(e) => setGameTitle(e.target.value)} placeholder="نام بازی، مثلاً Minecraft" minLength={2} maxLength={50} required />
          <select className="text-input" value={gameCategory} onChange={(e) => setGameCategory(e.target.value)} aria-label="سبک بازی">
            <option value="co-op">همکاری تیمی</option><option value="competitive">رقابتی و FPS</option><option value="survival">بقا</option><option value="adventure">ماجراجویی</option><option value="racing">مسابقه‌ای</option><option value="sandbox">Sandbox</option>
          </select>
          <input className="text-input" value={gameNote} onChange={(e) => setGameNote(e.target.value)} placeholder="توضیح کوتاه (اختیاری)" maxLength={180} />
          <button className="primary-button small" type="submit" disabled={busy}><Plus size={15} /> ساخت گروه</button>
        </form>
      </section>
      <div className="gaming-discover-head"><div><span className="mini-label">DISCOVER PARTIES</span><h2>دورهمی‌های در دسترس</h2></div><small>{visibleParties.length} گروه</small></div>
      <div className="gaming-filters" role="tablist" aria-label="فیلتر سبک بازی">
        <button type="button" className={partyFilter === "all" ? "active" : ""} aria-pressed={partyFilter === "all"} onClick={() => setPartyFilter("all")}>همه</button>
        <button type="button" className={partyFilter === "co-op" ? "active" : ""} aria-pressed={partyFilter === "co-op"} onClick={() => setPartyFilter("co-op")}>همکاری تیمی</button>
        <button type="button" className={partyFilter === "competitive" ? "active" : ""} aria-pressed={partyFilter === "competitive"} onClick={() => setPartyFilter("competitive")}>رقابتی</button>
        <button type="button" className={partyFilter === "survival" ? "active" : ""} aria-pressed={partyFilter === "survival"} onClick={() => setPartyFilter("survival")}>بقا</button>
        <button type="button" className={partyFilter === "adventure" ? "active" : ""} aria-pressed={partyFilter === "adventure"} onClick={() => setPartyFilter("adventure")}>ماجراجویی</button>
        <button type="button" className={partyFilter === "racing" ? "active" : ""} aria-pressed={partyFilter === "racing"} onClick={() => setPartyFilter("racing")}>مسابقه‌ای</button>
        <button type="button" className={partyFilter === "sandbox" ? "active" : ""} aria-pressed={partyFilter === "sandbox"} onClick={() => setPartyFilter("sandbox")}>Sandbox</button>
      </div>
      {visibleParties.length ? <div className="party-grid">{visibleParties.map((party) => {
        const mine = party.members?.some((member) => member.user_id === user.id);
        const mineReady = party.members?.find((member) => member.user_id === user.id)?.is_ready;
        const categoryLabel = ({ "co-op": "همکاری تیمی", competitive: "رقابتی", survival: "بقا", adventure: "ماجراجویی", racing: "مسابقه‌ای", sandbox: "Sandbox" } as Record<string, string>)[party.game_category || ""] || "گروهی";
        return <article className="party-card panel" key={party.id}><div className="party-card-top"><span className="quick-icon"><Gamepad2 /></span><span className="party-category">{categoryLabel}</span><span className="badge-soft">{party.members?.length || 0} عضو</span></div><h3>{party.game_title}</h3><p>{party.note || "برای این بازی دورهمی ساخته شده."}</p><small>سازنده: {party.creator?.display_name || "کاربر NEXUS"}</small><div className="party-members">{party.members?.slice(0,5).map((member) => <span title={member.profile?.display_name} key={member.user_id} className={member.is_ready ? "party-dot ready" : "party-dot"}>{initials(member.profile?.display_name)}</span>)}</div><div className="party-actions">{mine ? <button className="secondary-button" onClick={() => void readyParty(party.id)}>{mineReady ? <CheckCircle2 size={14} /> : <Clock3 size={14} />}{mineReady ? "آماده‌ام" : "اعلام آمادگی"}</button> : <button className="primary-button small" onClick={() => void joinParty(party.id)}>پیوستن</button>}<button className="secondary-button" onClick={() => { const room = `party-${party.id.slice(0, 12)}`; setRoomName(room); setActiveRoom(room); changeView("meet"); }}><Headphones size={14} /> اتاق صوتی</button></div></article>;
      })}</div> : <div className="panel empty-state"><div><div className="empty-illustration"><Gamepad2 /></div><h3>{parties.length ? "در این سبک گروه بازی‌ای پیدا نشد" : "هنوز گروه بازی فعالی نیست"}</h3><p>{parties.length ? "فیلتر دیگری رو انتخاب کن یا گروه تازه‌ای بساز." : "اولین گروه رو بساز تا دوستات بتونن بهش بپیوندن."}</p></div></div>}
    </>
  );

  const renderProfile = () => (
    <>
      <div className="page-heading"><div><span className="mini-label">ACCOUNT</span><h1>حساب کاربری</h1><p>مشخصات حساب و تنظیمات نشست فعلی.</p></div></div>
      <section className="panel profile-panel"><span className="avatar profile-avatar">{initials(user.displayName)}</span><div><h2>{user.displayName}</h2><p>@{user.username}</p><span className="badge-soft badge-ready"><CheckCircle2 size={12} /> حساب فعال</span></div></section>
      <section className="panel settings-row"><div><strong>رنگ‌بندی روشن</strong><small>با فعال‌سازی این گزینه، رنگ‌ها در همه بخش‌های NEXUS روشن می‌شوند.</small></div><button className={`theme-toggle ${theme === "light" ? "enabled" : ""}`} type="button" role="switch" aria-checked={theme === "light"} onClick={() => setTheme((current) => current === "dark" ? "light" : "dark")}><span>{theme === "light" ? <Sun size={16} /> : <Moon size={16} />}{theme === "light" ? "روشن" : "تیره"}</span><i /></button></section>
      <section className="panel settings-row"><div><strong>ذخیره‌سازی حساب</strong><small>اطلاعات حساب فعلاً فقط در همین مرورگر ذخیره می‌شود؛ برای همگام‌سازی بین دستگاه‌ها به دیتابیس مشترک نیاز داریم.</small></div><span className="badge-soft">محلی</span></section>
      <section className="panel settings-row"><div><strong>امضای سازنده</strong><small>Created by Shayan_ZP</small></div><Sparkles size={18} color="#8acaff" /></section>
      <button className="logout-button" onClick={() => void logout()}><LogOut size={16} /> خروج از حساب</button>
    </>
  );

  return (
    <div className="workspace">
      <aside className="sidebar">
        <a href="/workspace" className="brand-lockup"><span className="brand-mark">N</span><span>NEXUS<span className="brand-dot">.</span></span></a>
        <div className="sidebar-label">MAIN</div>
        <nav className="nav-list">{navItems.filter((item) => item.section === "MAIN").map((item) => <button key={item.id} className={`nav-item ${activeView === item.id ? "active" : ""}`} onClick={() => changeView(item.id)}><item.icon size={18} />{item.label}</button>)}</nav>
        <div className="sidebar-label" style={{ marginTop: 27 }}>EXPLORE</div>
        <nav className="nav-list">{navItems.filter((item) => item.section === "EXPLORE").map((item) => <button key={item.id} className={`nav-item ${activeView === item.id ? "active" : ""}`} onClick={() => changeView(item.id)}><item.icon size={18} />{item.label}</button>)}</nav>
        <div className="nav-spacer" />
        <div className="sidebar-bottom">
          <div className="sidebar-status"><div className="status-row"><span className="status-dot" /> هستهٔ ارتباطی NEXUS</div><p>حساب و پیام‌ها فعلاً محلی‌اند؛ تماس زنده از LiveKit عبور می‌کند.</p></div>
          <button className={`nav-item ${activeView === "profile" ? "active" : ""}`} onClick={() => changeView("profile")}><Settings2 size={18} /> تنظیمات</button>
          <div className="user-card"><span className="avatar">{initials(user.displayName)}</span><div className="user-card-copy"><strong>{user.displayName}</strong><small>@{user.username}</small></div><button className="icon-button" onClick={() => void logout()} aria-label="خروج"><LogOut size={15} /></button></div>
        </div>
      </aside>

      <main className="workspace-main">
        <header className="topbar">
          <div className="topbar-title"><small>THURSDAY, YOUR SPACE IS READY</small><strong>{viewTitles[activeView]}</strong></div>
          <div className="topbar-actions"><label className="search-box"><Search size={15} /><input placeholder="جست‌وجو در پیام‌ها…" aria-label="جست‌وجو در پیام‌ها" value={chatSearch} onFocus={() => setActiveView("messages")} onChange={(e) => { setChatSearch(e.target.value); setActiveView("messages"); }} /></label><button className="icon-button" aria-label="اعلان‌ها" onClick={() => notice("در نسخهٔ آزمایشی اعلان خوانده‌نشده‌ای نداری.")}><Bell size={17} /></button><button className="icon-button profile-shortcut" onClick={() => changeView("profile")} aria-label="پروفایل"><span>{initials(user.displayName)}</span></button></div>
        </header>
        <div className="content-wrap">
          {demoMode && <div className="demo-banner"><FlaskConical size={15} /><span><strong>حالت آزمایشی فعال است</strong> حساب، پیام‌ها و فضاها فعلاً فقط در همین مرورگر ذخیره می‌شوند؛ تماس زنده با LiveKit برقرار می‌شود.</span><button onClick={() => { clearDemoData(); window.location.href = "/login"; }}>بازنشانی</button></div>}
      {toast && <div className="toast">{toast}</div>}{error && <div className="form-error">{error}</div>}
          {activeView === "home" && renderHome()}
          {activeView === "messages" && renderMessages()}
          {activeView === "friends" && renderFriends()}
          {activeView === "communities" && renderCommunities()}
          {activeView === "meet" && renderMeet()}
          {activeView === "gaming" && renderGaming()}
          {activeView === "profile" && renderProfile()}
          <footer className="workspace-footer"><span>NEXUS <i>{demoMode ? "DEMO" : "V1"}</i></span><span>Created by <strong>Shayan_ZP</strong></span></footer>
        </div>
      </main>

      <nav className="mobile-nav">
        {[navItems[0], navItems[1], navItems[2], navItems[3], navItems[4], navItems[5]].map((item) => <button key={item.id} className={activeView === item.id ? "active" : ""} onClick={() => changeView(item.id)}><item.icon size={19} /><span>{item.id === "gaming" ? "Gaming" : item.label}</span></button>)}
      </nav>
    </div>
  );
}

function ShieldCheckIcon() {
  return <span aria-hidden="true">🔒</span>;
}
