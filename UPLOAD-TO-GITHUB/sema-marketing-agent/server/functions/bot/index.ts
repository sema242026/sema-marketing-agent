// Sema bot endpoint. Called by n8n (POST, secret header). GET serves the public demo campaign.
// Secrets (Supabase > Edge Functions > Secrets): GEMINI_API_KEY, BOT_SECRET, DEMO_CHAT_ID, optional GEMINI_MODEL, OPENAI_API_KEY, CF_ACCOUNT_ID, CF_API_TOKEN, STABILITY_API_KEY.
import { createClient } from "npm:@supabase/supabase-js@2";
import { type AI, handle, type Picture, type Post, type Shop, type Store } from "./logic.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
// 3.8 goes second: it has timed out in real use.
const MODELS = [...new Set([Deno.env.get("GEMINI_MODEL") ?? "gemini-3.5-flash-lite", "gemini-3.8-flash"])];
const DAILY = { shop: 30, all: 200 };
const demoChatId = Number(Deno.env.get("DEMO_CHAT_ID") ?? 0);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } });

async function must<T>(q: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await q;
  if (error) throw error;
  return data;
}

const store: Store = {
  getShop: (id) => must(db.from("bot_shops").select("*").eq("chat_id", id).maybeSingle()) as Promise<Shop | null>,
  saveShop: async (shop) => void await must(db.from("bot_shops").upsert({ ...shop, updated_at: new Date().toISOString() })),
  runningShops: async () => (await must(db.from("bot_shops").select("*").eq("state", "running").limit(50))) as Shop[],
  posts: async (id) => (await must(db.from("bot_posts").select("*").eq("chat_id", id).order("day"))) as Post[],
  replacePosts: async (id, posts) => {
    await must(db.from("bot_posts").delete().eq("chat_id", id));
    await must(db.from("bot_posts").insert(posts));
  },
  updatePost: async (id, day, patch) => void await must(db.from("bot_posts").update(patch).eq("chat_id", id).eq("day", day)),
  // the status filter makes a double tap post only once
  claimPost: async (id, day) =>
    ((await must(db.from("bot_posts").update({ status: "posted", posted_at: new Date().toISOString() })
      .eq("chat_id", id).eq("day", day).eq("status", "approved").select("id"))) as unknown[]).length > 0,
  addFeedback: async (id, note) => void await must(db.from("bot_feedback").insert({ chat_id: id, note })),
  feedback: async (id) =>
    ((await must(db.from("bot_feedback").select("note").eq("chat_id", id).order("created_at"))) as { note: string }[]).map((r) => r.note),
  clear: async (id) => void await must(db.from("bot_shops").delete().eq("chat_id", id)),
  shopByCode: (code) => must(db.from("bot_shops").select("*").eq("link_code", code).maybeSingle()) as Promise<Shop | null>,
  useQuota: async (id) => {
    const since = new Date(Date.now() - 864e5).toISOString();
    const count = async (mine: boolean) => {
      let q = db.from("bot_usage").select("id", { count: "exact", head: true }).gte("created_at", since);
      if (mine) q = q.eq("chat_id", id);
      const { count, error } = await q;
      if (error) throw error;
      return count ?? 0;
    };
    if (await count(true) >= DAILY.shop || await count(false) >= DAILY.all) return false;
    await must(db.from("bot_usage").insert({ chat_id: id }));
    return true;
  },
};

const ai: AI = async (prompt, schema, audio) => {
  const gemini = Deno.env.get("GEMINI_API_KEY");
  if (!gemini) throw new Error("GEMINI_API_KEY is not set");
  const parts: unknown[] = [{ text: prompt }];
  if (audio) parts.push({ inline_data: { mime_type: audio.mime, data: audio.data } });
  const body = JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json", responseSchema: schema } });
  const headers = new Headers({ "Content-Type": "application/json" });
  headers.set("x-goog-api-key", gemini);
  for (const model of MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST", headers, body,
      signal: AbortSignal.timeout(60000),
    }).catch(() => null);
    if (!res?.ok) { console.error("Gemini", model, res?.status, await res?.text()); continue; }
    try {
      const data = await res.json();
      return JSON.parse(data.candidates[0].content.parts.map((p: { text?: string }) => p.text ?? "").join(""));
    } catch (e) { console.error("Bad AI reply", model, e); }
  }
  throw new Error("AI unavailable");
};

// Public page data: the demo shop only, and no chat numbers or raw messages.
async function publicCampaign() {
  if (!demoChatId) return json({ error: "The demo shop is not set up yet." }, 503);
  const shop = await store.getShop(demoChatId);
  const posts = await store.posts(demoChatId);
  const results = await store.feedback(demoChatId);
  return json({
    business: shop?.business ?? "", goal: shop?.goal ?? "",
    posts: posts.map(({ day, title, body, photo_idea, ad_script, status }) => ({ day, title, body, photo_idea, ad_script, status })),
    results: results.slice(-10),
  });
}

// Paid, better pictures from OpenAI.
async function drawOpenAI(prompt: string, key: string): Promise<Uint8Array> {
  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-image-2.6-flare", prompt, size: "1024x1024", quality: "medium", output_format: "jpeg" }),
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status} ${(await res.text()).slice(0, 300)}`);
  const { data } = await res.json();
  return Uint8Array.from(atob(data[0].b64_json), (c) => c.charCodeAt(0));
}

async function drawCloudflare(prompt: string, account: string, token: string): Promise<Uint8Array> {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
    method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ prompt }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Cloudflare ${res.status}`);
  const { result } = await res.json();
  return Uint8Array.from(atob(result.image), (c) => c.charCodeAt(0));
}

async function drawStability(prompt: string, key: string): Promise<Uint8Array> {
  const form = new FormData();
  form.set("prompt", prompt);
  form.set("output_format", "jpeg");
  const res = await fetch("https://api.stability.ai/v2beta/stable-image/generate/core", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, Accept: "image/*" }, body: form,
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Stability ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

// No key needed, so this is the last resort.
async function drawFree(prompt: string): Promise<Uint8Array> {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=768&height=768&safe=true&seed=${seed}`;
  let res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (res.status === 429) { // the free service asks us to slow down: wait once, then retry
    await new Promise((r) => setTimeout(r, 8000));
    res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  }
  if (!res.ok || !res.headers.get("content-type")?.startsWith("image/jpeg")) throw new Error(`Pollinations ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

// Tries each picture tool in turn until one works: OpenAI, Cloudflare, Stability, then the free one.
// A tool is skipped if its secret is not set. OpenAI and Stability cost money or credits: owner's shop only.
async function draw(prompt: string, owner: boolean): Promise<Uint8Array> {
  const openai = owner && Deno.env.get("OPENAI_API_KEY");
  const account = Deno.env.get("CF_ACCOUNT_ID"), token = Deno.env.get("CF_API_TOKEN");
  const stability = owner && Deno.env.get("STABILITY_API_KEY");
  const tools: (() => Promise<Uint8Array>)[] = [];
  if (openai) tools.push(() => drawOpenAI(prompt, openai));
  if (account && token) tools.push(() => drawCloudflare(prompt, account, token));
  if (stability) tools.push(() => drawStability(prompt, stability));
  for (const tool of tools) {
    try { return await tool(); } catch (e) { console.error("Picture tool failed", e); }
  }
  return drawFree(prompt);
}

// Kept in our own public bucket, so the picture the owner approved is the one that gets posted.
const pictureFor = (owner: boolean): Picture => async (prompt) => {
  try {
    const name = `${crypto.randomUUID()}.jpg`;
    const bucket = db.storage.from("post-images");
    const bytes = await draw(prompt, owner);
    const { error } = await bucket.upload(name, bytes, { contentType: "image/jpeg" });
    if (error) throw error;
    return bucket.getPublicUrl(name).data.publicUrl;
  } catch (e) {
    console.error("Picture", e);
    return null;
  }
};

Deno.serve(async (req) => {
  let chat = 0;
  try {
    if (req.method === "GET") return await publicCampaign();
    if (req.method !== "POST") return json({ error: "Use GET or POST" }, 405);
    const expected = Deno.env.get("BOT_SECRET");
    if (!expected || req.headers.get("x-sema-secret") !== expected) return json({ error: "Not allowed" }, 401);
    const input = await req.json();
    chat = Number(input.chat_id) || 0;
    const today = new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10); // Nairobi date
    const owner = demoChatId !== 0 && chat === demoChatId;
    const fast = owner && !!Deno.env.get("OPENAI_API_KEY"); // the free service cannot take several at once
    return json({ actions: await handle(input, { store, ai, demoChatId, today, picture: pictureFor(owner), pictureBatch: fast ? 4 : 1 }) });
  } catch (e) {
    console.error(e);
    const actions = chat ? [{ to: "owner", chat_id: chat, text: "Sorry, something went wrong. Please try again in a minute.", buttons: false }] : [];
    return json({ actions, error: "Something went wrong" });
  }
});
