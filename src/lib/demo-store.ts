"use client";

export type DemoUser = { id: string; username: string; displayName: string; avatarKey: string | null };
export type DemoProfile = { id: string; username: string; display_name: string; avatar_key: string | null };
export type DemoFriendship = { id: string; status: "pending" | "accepted" | "blocked"; requester_id: string; addressee_id: string; requester: DemoProfile; addressee: DemoProfile; created_at: string };
export type DemoConversation = { id: string; title: string; kind: string; peer: { id: string; username: string; displayName: string; avatarKey: string | null } | null; lastMessage: string; updatedAt: string };
export type DemoAttachment = { name: string; type: string; size: number; data: string };
export type DemoMessage = {
  id: string; content: string; created_at: string; sender_id: string;
  sender?: { username?: string; display_name?: string };
  attachment?: DemoAttachment;
  reply_to?: { id: string; content: string; sender_name: string } | null;
  forwarded_from?: { conversation_title: string; message_id: string } | null;
  edited_at?: string;
  pinned?: boolean;
  reactions?: Record<string, string[]>;
};
export type DemoCommunity = { id: string; name: string; description: string; role: string; inviteCode: string | null; createdAt: string };
export type DemoChannel = { id: string; name: string; kind: "text" | "voice" | "video" | "gaming"; position: number };
export type DemoChannelMessage = DemoMessage;
export type DemoParty = { id: string; game_title: string; game_category?: string; note: string; creator: { username: string; display_name: string } | null; members: { user_id: string; is_ready: boolean; profile: { username: string; display_name: string } | null }[] };
type DemoAccount = DemoUser & { salt: string; passwordHash: string };
type DemoState = {
  version: 1;
  activeUserId: string | null;
  accounts: DemoAccount[];
  friendships: DemoFriendship[];
  conversations: DemoConversation[];
  messages: Record<string, DemoMessage[]>;
  communities: DemoCommunity[];
  channels: Record<string, DemoChannel[]>;
  channelMessages: Record<string, DemoChannelMessage[]>;
  parties: DemoParty[];
};

const STORAGE_KEY = "nexus.demo.v1";
const now = () => new Date().toISOString();
const makeId = (prefix: string) => `${prefix}_${crypto.randomUUID()}`;

function readState(): DemoState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DemoState;
    return parsed?.version === 1 ? parsed : null;
  } catch {
    return null;
  }
}
function writeState(state: DemoState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
export function isDemoMode() {
  return Boolean(readState()?.activeUserId);
}
export function getDemoUser(): DemoUser | null {
  const state = readState();
  if (!state?.activeUserId) return null;
  const account = state.accounts.find((item) => item.id === state.activeUserId);
  return account ? { id: account.id, username: account.username, displayName: account.displayName, avatarKey: account.avatarKey } : null;
}

function emptyState(): DemoState {
  return {
    version: 1, activeUserId: null, accounts: [], friendships: [], conversations: [],
    messages: {}, communities: [], channels: {}, channelMessages: {}, parties: [],
  };
}
function seedForUser(state: DemoState, user: DemoUser) {
  if (state.conversations.length || state.friendships.length || state.communities.length) return;
  const armin: DemoProfile = { id: "demo_friend_armin", username: "armin", display_name: "آرمین", avatar_key: "orbit" };
  const nika: DemoProfile = { id: "demo_friend_nika", username: "nika", display_name: "نیکا", avatar_key: "comet" };
  const stamp = new Date().toISOString();
  state.friendships = [
    { id: "demo_friendship_armin", status: "accepted", requester_id: user.id, addressee_id: armin.id,
      requester: { id: user.id, username: user.username, display_name: user.displayName, avatar_key: user.avatarKey },
      addressee: armin, created_at: stamp },
    { id: "demo_friendship_nika", status: "pending", requester_id: nika.id, addressee_id: user.id,
      requester: nika, addressee: { id: user.id, username: user.username, display_name: user.displayName, avatar_key: user.avatarKey }, created_at: stamp },
  ];
  const conversationId = "demo_conversation_armin";
  state.conversations = [{
    id: conversationId, title: armin.display_name, kind: "direct",
    peer: { id: armin.id, username: armin.username, displayName: armin.display_name, avatarKey: armin.avatar_key },
    lastMessage: "امشب یه دست بازی بزنیم؟", updatedAt: stamp,
  }];
  state.messages[conversationId] = [
    { id: "demo_msg_1", content: "سلام! به NEXUS خوش اومدی 👋", created_at: new Date(Date.now() - 3600_000).toISOString(), sender_id: armin.id, sender: { username: armin.username, display_name: armin.display_name } },
    { id: "demo_msg_2", content: "اینجا می‌تونی پیام‌ها، دوستان و گروه‌های بازی رو امتحان کنی.", created_at: new Date(Date.now() - 3500_000).toISOString(), sender_id: armin.id, sender: { username: armin.username, display_name: armin.display_name } },
    { id: "demo_msg_3", content: "امشب یه دست بازی بزنیم؟", created_at: new Date(Date.now() - 60_000).toISOString(), sender_id: armin.id, sender: { username: armin.username, display_name: armin.display_name } },
  ];
  const communityId = "demo_community_friends";
  const inviteCode = "4e45585553465249";
  state.communities = [{
    id: communityId, name: "دورهمی دوستان", description: "فضای آزمایشی گروه برای تست NEXUS",
    role: "owner", inviteCode, createdAt: stamp,
  }];
  const generalId = "demo_channel_general";
  const voiceId = "demo_channel_voice";
  state.channels[communityId] = [
    { id: generalId, name: "general", kind: "text", position: 0 },
    { id: voiceId, name: "voice", kind: "voice", position: 1 },
  ];
  state.channelMessages[generalId] = [
    { id: "demo_channel_msg_1", content: "این کانال عمومی کامیونیتی آزمایشی است.", created_at: new Date(Date.now() - 1800_000).toISOString(), sender_id: armin.id, sender: { username: armin.username, display_name: armin.display_name } },
    { id: "demo_channel_msg_2", content: "پیام‌ها در همین مرورگر ذخیره می‌شن.", created_at: new Date(Date.now() - 900_000).toISOString(), sender_id: user.id, sender: { username: user.username, display_name: user.displayName } },
  ];
  state.parties = [{
    id: "demo_party_minecraft", game_title: "Minecraft", game_category: "sandbox", note: "امشب برای ساختن یه دنیای جدید دور هم جمع می‌شیم.",
    creator: { username: armin.username, display_name: armin.display_name },
    members: [
      { user_id: armin.id, is_ready: true, profile: { username: armin.username, display_name: armin.display_name } },
      { user_id: user.id, is_ready: false, profile: { username: user.username, display_name: user.displayName } },
    ],
  }];
}

async function passwordDigest(salt: string, password: string) {
  if (!crypto?.subtle) throw new Error("برای حالت آزمایشی، از مرورگر به‌روز و اتصال امن HTTPS استفاده کن.");
  const bytes = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((item) => item.toString(16).padStart(2, "0")).join("");
}
function makeSalt() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes).map((item) => item.toString(16).padStart(2, "0")).join("");
}
export async function demoAuthenticate(mode: "login" | "register", values: { username?: string; password?: string; displayName?: string }): Promise<DemoUser> {
  const state = readState() || emptyState();
  const username = (values.username || "").trim().toLowerCase();
  const password = values.password || "";
  let account = state.accounts.find((item) => item.username === username);
  if (mode === "register") {
    if (account) throw new Error("این نام کاربری در همین مرورگر قبلاً ثبت شده است.");
    const salt = makeSalt();
    const passwordHash = await passwordDigest(salt, password);
    const user: DemoUser = { id: makeId("demo_user"), username, displayName: (values.displayName || username).trim(), avatarKey: "orbit" };
    account = { ...user, salt, passwordHash };
    state.accounts.push(account);
    seedForUser(state, user);
  } else {
    if (!account) throw new Error("این حساب در حالت آزمایشی پیدا نشد. از ورود سریع آزمایشی یا ثبت‌نام استفاده کن.");
    const candidate = await passwordDigest(account.salt, password);
    if (candidate !== account.passwordHash) throw new Error("نام کاربری یا رمز عبور درست نیست.");
  }
  state.activeUserId = account.id;
  writeState(state);
  return { id: account.id, username: account.username, displayName: account.displayName, avatarKey: account.avatarKey };
}
export function demoQuickLogin(): DemoUser {
  const state = readState() || emptyState();
  let account = state.accounts.find((item) => item.username === "shayan_demo");
  if (!account) {
    const user: DemoUser = { id: "demo_user_shayan", username: "shayan_demo", displayName: "Shayan", avatarKey: "orbit" };
    account = { ...user, salt: "demo-only-salt", passwordHash: "demo-only" };
    state.accounts.push(account);
    seedForUser(state, user);
  }
  state.activeUserId = account.id;
  writeState(state);
  return { id: account.id, username: account.username, displayName: account.displayName, avatarKey: account.avatarKey };
}
export function demoLogout() {
  const state = readState();
  if (!state) return;
  state.activeUserId = null;
  writeState(state);
}
export function clearDemoData() {
  window.localStorage.removeItem(STORAGE_KEY);
}
export function mutateDemo<T>(callback: (state: DemoState, user: DemoUser) => T): T | null {
  const state = readState();
  if (!state?.activeUserId) return null;
  const account = state.accounts.find((item) => item.id === state.activeUserId);
  if (!account) return null;
  const user: DemoUser = { id: account.id, username: account.username, displayName: account.displayName, avatarKey: account.avatarKey };
  const result = callback(state, user);
  writeState(state);
  return result;
}
export function readDemo<T>(callback: (state: DemoState, user: DemoUser) => T): T | null {
  const state = readState();
  if (!state?.activeUserId) return null;
  const account = state.accounts.find((item) => item.id === state.activeUserId);
  if (!account) return null;
  return callback(state, { id: account.id, username: account.username, displayName: account.displayName, avatarKey: account.avatarKey });
}
