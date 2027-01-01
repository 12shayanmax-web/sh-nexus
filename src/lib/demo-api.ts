"use client";

import {
  mutateDemo, readDemo, getDemoUser, demoLogout,
  type DemoUser, type DemoProfile, type DemoMessage, type DemoParty, type DemoCommunity, type DemoChannel,
} from "@/lib/demo-store";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json" },
});
const fail = (error: string, status = 400) => json({ error }, status);
const parseBody = (init?: RequestInit) => {
  try { return init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {}; }
  catch { return {}; }
};
const id = (prefix: string) => `${prefix}_${crypto.randomUUID()}`;
const stamp = () => new Date().toISOString();
const asProfile = (user: DemoUser): DemoProfile => ({
  id: user.id, username: user.username, display_name: user.displayName, avatar_key: user.avatarKey,
});

export async function nexusFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (!getDemoUser()) return fetch(input, init);
  const url = new URL(typeof input === "string" || input instanceof URL ? input.toString() : input.url, window.location.origin);
  const method = (init?.method || "GET").toUpperCase();
  const body = parseBody(init);
  const path = url.pathname;

  if (path === "/api/auth/me" && method === "GET") {
    const user = getDemoUser();
    return user ? json({ user }) : fail("وارد حساب نشده‌ای.", 401);
  }
  if (path === "/api/auth/logout" && method === "POST") {
    demoLogout();
    return json({ ok: true });
  }

  if (path === "/api/friends" && method === "GET") {
    const friendships = readDemo((state) => state.friendships) || [];
    return json({ friendships });
  }
  if (path === "/api/friends" && method === "POST") {
    const username = String(body.username || "").trim().toLowerCase();
    const known = readDemo((state, user) => {
      const existing = state.friendships.find((item) => item.requester.username === username || item.addressee.username === username);
      if (username === user.username || existing) return null;
      const profile = [
        { id: "demo_friend_armin", username: "armin", display_name: "آرمین", avatar_key: "orbit" },
        { id: "demo_friend_nika", username: "nika", display_name: "نیکا", avatar_key: "comet" },
        { id: "demo_friend_mika", username: "mika", display_name: "میکا", avatar_key: "wave" },
        { id: "demo_friend_daniyal", username: "daniyal", display_name: "دانیال", avatar_key: "spark" },
      ].find((item) => item.username === username);
      return profile || null;
    });
    if (!known) return fail("کاربر آزمایشی پیدا نشد. برای تست از armin، nika، mika یا daniyal استفاده کن.", 404);
    const result = mutateDemo((state, user) => {
      const requester = asProfile(user);
      state.friendships.push({ id: id("friendship"), status: "pending", requester_id: user.id, addressee_id: known.id, requester, addressee: known, created_at: stamp() });
      return true;
    });
    return result ? json({ ok: true }, 201) : fail("حالت آزمایشی فعال نیست.", 401);
  }
  if (path === "/api/friends" && method === "PATCH") {
    const result = mutateDemo((state, user) => {
      const item = state.friendships.find((friend) => friend.id === body.friendshipId && friend.addressee_id === user.id && friend.status === "pending");
      if (!item) return false;
      item.status = "accepted";
      return true;
    });
    return result ? json({ ok: true }) : fail("درخواست پیدا نشد یا قبلاً بررسی شده است.", 404);
  }

  if (path === "/api/conversations" && method === "GET") {
    return json({ conversations: readDemo((state) => state.conversations) || [] });
  }
  if (path === "/api/conversations" && method === "POST") {
    const requestedNames = Array.isArray(body.usernames)
      ? [...new Set(body.usernames.map((item) => String(item).trim().toLowerCase()))]
      : null;
    if (requestedNames) {
      if (requestedNames.length < 2 || requestedNames.length > 14 || requestedNames.some((name) => !/^[a-z0-9_]{3,24}$/.test(name))) {
        return fail("برای گروه، ۲ تا ۱۴ نام کاربری معتبر وارد کن.");
      }
      const title = String(body.title || "گروه دوستان").trim();
      if (title.length < 2 || title.length > 60) return fail("نام گروه باید بین ۲ تا ۶۰ نویسه باشد.");
      const result = mutateDemo((state, user) => {
        const profiles = requestedNames.map((username) => state.friendships.find((item) => item.status === "accepted" && (
          (item.requester_id === user.id && item.addressee.username === username) ||
          (item.addressee_id === user.id && item.requester.username === username)
        ))).filter(Boolean).map((friend) => friend!.requester_id === user.id ? friend!.addressee : friend!.requester);
        if (profiles.length !== requestedNames.length) return { error: "همه اعضای گروه باید دوست تأییدشده باشند." };
        const conversationId = id("group_conversation");
        state.conversations.unshift({
          id: conversationId, title, kind: "group", peer: null, lastMessage: "", updatedAt: stamp(),
        });
        state.messages[conversationId] = [];
        return { conversationId };
      });
      if (!result) return fail("حالت آزمایشی فعال نیست.", 401);
      if ("error" in result && typeof result.error === "string") return fail(result.error, 403);
      return json(result, 201);
    }

    const username = String(body.username || "").toLowerCase();
    const result = mutateDemo((state, user) => {
      const friend = state.friendships.find((item) => item.status === "accepted" && (
        (item.requester_id === user.id && item.addressee.username === username) ||
        (item.addressee_id === user.id && item.requester.username === username)
      ));
      if (!friend) return { error: "برای شروع گفت‌وگو، ابتدا باید درخواست دوستی پذیرفته شود." };
      const profile = friend.requester_id === user.id ? friend.addressee : friend.requester;
      const existing = state.conversations.find((conversation) => conversation.kind === "direct" && conversation.peer?.id === profile.id);
      if (existing) return { conversationId: existing.id };
      const conversationId = id("conversation");
      state.conversations.unshift({
        id: conversationId, title: profile.display_name, kind: "direct",
        peer: { id: profile.id, username: profile.username, displayName: profile.display_name, avatarKey: profile.avatar_key },
        lastMessage: "", updatedAt: stamp(),
      });
      state.messages[conversationId] = [];
      return { conversationId };
    });
    if (!result) return fail("حالت آزمایشی فعال نیست.", 401);
    if ("error" in result && typeof result.error === "string") return fail(result.error, 403);
    return json(result, 201);
  }

  const messageRoute = path.match(/^\/api\/conversations\/([^/]+)\/messages$/);
  if (messageRoute) {
    const conversationId = messageRoute[1];
    if (method === "GET") {
      const messages = readDemo((state, user) => {
        const conversation = state.conversations.find((item) => item.id === conversationId);
        if (!conversation) return null;
        return state.messages[conversationId] || [];
      });
      return messages ? json({ messages }) : fail("گفت‌وگو پیدا نشد.", 404);
    }
    if (method === "POST") {
      const content = String(body.content || "").trim();
      if (!content || content.length > 4000) return fail("پیام باید بین ۱ تا ۴۰۰۰ نویسه باشد.");
      const result = mutateDemo((state, user) => {
        const conversation = state.conversations.find((item) => item.id === conversationId);
        if (!conversation) return null;
        const message: DemoMessage = {
          id: id("message"), content, created_at: stamp(), sender_id: user.id,
          sender: { username: user.username, display_name: user.displayName },
        };
        state.messages[conversationId] = [...(state.messages[conversationId] || []), message];
        conversation.lastMessage = content;
        conversation.updatedAt = message.created_at;
        return message;
      });
      return result ? json({ message: result }, 201) : fail("گفت‌وگو پیدا نشد.", 404);
    }
  }

  if (path === "/api/communities" && method === "GET") {
    return json({ communities: readDemo((state) => state.communities) || [] });
  }
  if (path === "/api/communities" && method === "POST") {
    if (body.action === "create") {
      const name = String(body.name || "").trim();
      const description = String(body.description || "").trim();
      if (name.length < 2 || name.length > 60 || description.length > 240) return fail("نام یا توضیحات کامیونیتی معتبر نیست.");
      const result = mutateDemo((state) => {
        const community: DemoCommunity = {
          id: id("community"), name, description, role: "owner",
          inviteCode: Array.from(crypto.getRandomValues(new Uint8Array(8))).map((x) => x.toString(16).padStart(2, "0")).join(""),
          createdAt: stamp(),
        };
        state.communities.unshift(community);
        state.channels[community.id] = [
          { id: id("channel"), name: "general", kind: "text", position: 0 },
          { id: id("channel"), name: "voice", kind: "voice", position: 1 },
        ];
        return community;
      });
      return result ? json({ community: result }, 201) : fail("حالت آزمایشی فعال نیست.", 401);
    }
    if (body.action === "join") {
      const inviteCode = String(body.inviteCode || "").trim().toLowerCase();
      const result = mutateDemo((state) => {
        const community = state.communities.find((item) => item.inviteCode === inviteCode);
        return community ? community.id : null;
      });
      return result ? json({ communityId: result }) : fail("کد دعوتی با این مقدار در داده‌های آزمایشی پیدا نشد.", 404);
    }
  }

  const channelsRoute = path.match(/^\/api\/communities\/([^/]+)\/channels$/);
  if (channelsRoute) {
    const communityId = channelsRoute[1];
    if (method === "GET") {
      const result = readDemo((state) => {
        const community = state.communities.find((item) => item.id === communityId);
        return community ? { channels: state.channels[communityId] || [], canManage: community.role === "owner" || community.role === "admin" } : null;
      });
      return result ? json(result) : fail("کامیونیتی پیدا نشد.", 404);
    }
    if (method === "POST") {
      const name = String(body.name || "").trim().replace(/\s+/g, "-");
      const kind = String(body.kind || "text") as DemoChannel["kind"];
      if (!name || name.length > 50 || !["text", "voice", "video", "gaming"].includes(kind)) return fail("نام یا نوع کانال معتبر نیست.");
      const result = mutateDemo((state) => {
        const community = state.communities.find((item) => item.id === communityId);
        if (!community || !["owner", "admin"].includes(community.role)) return null;
        const channel: DemoChannel = { id: id("channel"), name, kind, position: (state.channels[communityId] || []).length };
        state.channels[communityId] = [...(state.channels[communityId] || []), channel];
        return channel;
      });
      return result ? json({ channel: result }, 201) : fail("اجازه ساخت کانال را نداری.", 403);
    }
  }

  const channelMessageRoute = path.match(/^\/api\/channels\/([^/]+)\/messages$/);
  if (channelMessageRoute) {
    const channelId = channelMessageRoute[1];
    if (method === "GET") {
      const result = readDemo((state) => {
        const allowed = Object.values(state.channels).flat().some((item) => item.id === channelId && item.kind === "text");
        return allowed ? (state.channelMessages[channelId] || []) : null;
      });
      return result ? json({ messages: result }) : fail("کانال متنی پیدا نشد.", 404);
    }
    if (method === "POST") {
      const content = String(body.content || "").trim();
      if (!content || content.length > 4000) return fail("پیام باید بین ۱ تا ۴۰۰۰ نویسه باشد.");
      const result = mutateDemo((state, user) => {
        const allowed = Object.values(state.channels).flat().some((item) => item.id === channelId && item.kind === "text");
        if (!allowed) return null;
        const message: DemoMessage = { id: id("channel_message"), content, created_at: stamp(), sender_id: user.id, sender: { username: user.username, display_name: user.displayName } };
        state.channelMessages[channelId] = [...(state.channelMessages[channelId] || []), message];
        return message;
      });
      return result ? json({ message: result }, 201) : fail("کانال متنی پیدا نشد.", 404);
    }
  }

  if (path === "/api/gaming/parties" && method === "GET") {
    return json({ parties: readDemo((state) => state.parties) || [] });
  }
  if (path === "/api/gaming/parties" && method === "POST") {
    const gameTitle = String(body.gameTitle || "").trim();
    const note = String(body.note || "").trim();
    const category = String(body.category || "co-op");
    const allowedCategories = ["co-op", "competitive", "survival", "adventure", "racing", "sandbox"];
    if (gameTitle.length < 2 || gameTitle.length > 50 || note.length > 180 || !allowedCategories.includes(category)) return fail("نام بازی، سبک یا توضیحات معتبر نیست.");
    const result = mutateDemo((state, user) => {
      const profile = { username: user.username, display_name: user.displayName };
      const party: DemoParty = {
        id: id("party"), game_title: gameTitle, game_category: category, note,
        creator: profile, members: [{ user_id: user.id, is_ready: true, profile }],
      };
      state.parties.unshift(party);
      return party;
    });
    return result ? json({ partyId: result.id }, 201) : fail("حالت آزمایشی فعال نیست.", 401);
  }
  const partyRoute = path.match(/^\/api\/gaming\/parties\/([^/]+)\/(join|ready)$/);
  if (partyRoute && method === "POST") {
    const [, partyId, action] = partyRoute;
    const result = mutateDemo((state, user) => {
      const party = state.parties.find((item) => item.id === partyId);
      if (!party) return null;
      let member = party.members.find((item) => item.user_id === user.id);
      if (action === "join" && !member) {
        member = { user_id: user.id, is_ready: false, profile: { username: user.username, display_name: user.displayName } };
        party.members.push(member);
      }
      if (action === "ready" && member) member.is_ready = !member.is_ready;
      return member ? { isReady: member.is_ready } : null;
    });
    return result ? json(result) : fail("گروه پیدا نشد یا ابتدا باید عضو شوی.", 404);
  }

  if (path === "/api/livekit/token" && method === "POST") {
    return fail("این فقط محیط آزمایشی محلی است. برای تماس بین کاربران، سرویس LiveKit باید متصل شود.", 503);
  }

  return fail("این بخش در حالت آزمایشی هنوز پشتیبانی نمی‌شود.", 501);
}
