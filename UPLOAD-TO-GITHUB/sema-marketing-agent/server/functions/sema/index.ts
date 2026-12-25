// Sema web API (contract: docs/SPEC.md). I/O only; rules live in logic.ts.
// Secrets (Supabase > Edge Functions > Secrets): GEMINI_API_KEY, optional GEMINI_MODEL.
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  addDays, analyzePrompt, ANALYSIS_SCHEMA, chunk, Fail, isUuid, type Kind, LIMITS, localDate, normAnalysis, normPlan,
  normRewrite, parseBrief, parsePatch, parsePhoto, planPrompt, planSchema, planSlots, type Prompt, publicCampaign,
  publicItem, REWRITE_SCHEMA, rewritePrompt, text,
} from "./logic.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const MODELS = [Deno.env.get("GEMINI_MODEL") ?? "gemini-3.5-flash-lite", "gemini-3.8-flash"];
const BUCKET = "product-photos";
// Supabase returns 504 after 150s, so all AI work (both models) must finish well before that.
const AI_BUDGET_MS = 130_000;
const FIRST_TRY_MS = 60_000;
const RETRY_WAIT_MS = 4_000;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// deno-lint-ignore no-explicit-any
async function must(q: PromiseLike<{ data: any; error: unknown }>, message = "Database error") {
  const { data, error } = await q;
  if (error) {
    console.error(error);
    throw new Fail(message, 500);
  }
  return data;
}

const sha = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");

// A signed-in user owns data by user id; everyone else by the device token.
async function ownerOf(req: Request, deviceToken: unknown) {
  const device = typeof deviceToken === "string" ? deviceToken : "";
  if (device.length < 32 || device.length > 200 || device.startsWith("user:")) throw new Fail("Bad owner token", 401);
  const bearer = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  let role = "";
  try {
    role = JSON.parse(atob(bearer.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role;
  } catch { /* not a user token */ }
  if (role !== "authenticated") return await sha(device);
  // never fall back to the device here, or a signed-in user would silently see other data
  const { data } = await db.auth.getUser(bearer);
  if (!data?.user) throw new Fail("Please sign in again.", 401);
  return await sha(`user:${data.user.id}`);
}

// The row is written before counting, so parallel requests cannot slip past the limit.
async function useQuota(owner: string, kind: Kind) {
  const row = await must(db.from("usage_log").insert({ owner_hash: owner, kind }).select("id").single());
  const since = new Date(Date.now() - 864e5).toISOString();
  const count = async (mine: boolean) => {
    let q = db.from("usage_log").select("id", { count: "exact", head: true }).eq("kind", kind).gte("created_at", since);
    if (mine) q = q.eq("owner_hash", owner);
    const { count, error } = await q;
    if (error) throw new Fail("Database error", 500);
    return count ?? 0;
  };
  if (await count(true) > LIMITS[kind].owner || await count(false) > LIMITS[kind].all) {
    await db.from("usage_log").delete().eq("id", row.id);
    throw new Fail("Daily free limit reached. Please try again tomorrow.", 429);
  }
}

// Ask the first model, then the backup. `check` returns null for an unusable answer.
async function askGemini<T>(
  prompt: Prompt,
  schema: unknown,
  check: (out: unknown) => T | null,
  deadline: number,
  photo?: { mime: string; data: string } | null,
): Promise<T> {
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) throw new Fail("The AI key is not set up yet.", 503);
  const parts: unknown[] = [{ text: prompt.user }];
  if (photo) parts.push({ inline_data: { mime_type: photo.mime, data: photo.data } });
  // Free tier models are sometimes overloaded for a few seconds, so go round both twice.
  for (const [i, model] of [...MODELS, ...MODELS].entries()) {
    if (i === MODELS.length) await new Promise((r) => setTimeout(r, RETRY_WAIT_MS));
    const left = deadline - Date.now();
    const timeout = i === 0 ? Math.min(left, FIRST_TRY_MS) : left;
    if (timeout < 3000) break;
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: prompt.system }] },
          contents: [{ role: "user", parts }],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: schema,
            // less thinking = faster. 3.8 Flash has no "minimal" level.
            thinkingConfig: { thinkingLevel: model.includes("lite") ? "minimal" : "low" },
          },
        }),
        signal: AbortSignal.timeout(timeout),
      });
      if (!res.ok) {
        console.error("Gemini", model, res.status, await res.text());
        continue;
      }
      const data = await res.json();
      const out = JSON.parse(
        data.candidates[0].content.parts.filter((p: { thought?: boolean }) => !p.thought)
          .map((p: { text?: string }) => p.text ?? "").join(""),
      );
      const good = check(out);
      if (good) return good;
      console.error("Incomplete AI reply", model);
    } catch (e) {
      console.error("Gemini failed", model, e);
    }
  }
  throw new Fail("The AI is busy. Please try again in a minute.", 502);
}

async function findCampaign(owner: string, id: unknown) {
  const data = isUuid(id)
    ? await must(db.from("campaigns").select("*, items(*)").eq("id", id).eq("owner_hash", owner).maybeSingle())
    : null;
  if (!data) throw new Fail("Plan not found", 404);
  return data;
}

async function findItem(owner: string, id: unknown) {
  const data = isUuid(id)
    ? await must(db.from("items").select("*, campaigns!inner(owner_hash, country, created_at)")
      .eq("id", id).eq("campaigns.owner_hash", owner).maybeSingle())
    : null;
  if (!data) throw new Fail("Post not found", 404);
  return data;
}

async function campaignReply(owner: string, id: unknown) {
  const row = await findCampaign(owner, id);
  let url = "";
  if (row.photo_path?.startsWith(`${owner}/`)) {
    const { data } = await db.storage.from(BUCKET).createSignedUrl(row.photo_path, 3600);
    url = data?.signedUrl ?? "";
  }
  return publicCampaign(row, url);
}

// deno-lint-ignore no-explicit-any
type Body = Record<string, any>;
const actions: Record<string, (owner: string, body: Body) => Promise<unknown>> = {
  async analyze(owner, body) {
    const description = text(body.description, 2000, "description", false);
    const photo = parsePhoto(body.photo);
    if (!description && !photo) throw new Fail("Add a description or a photo.");
    await useQuota(owner, "analyze");
    const result = await askGemini(
      analyzePrompt(description, !!photo), ANALYSIS_SCHEMA, normAnalysis, Date.now() + AI_BUDGET_MS, photo,
    );
    let photo_path = "";
    if (photo) {
      photo_path = `${owner}/${crypto.randomUUID()}.${photo.ext}`;
      await must(db.storage.from(BUCKET).upload(photo_path, photo.bytes, { contentType: photo.mime }), "Could not save the photo");
    }
    return { ...result, photo_path };
  },

  async generate(owner, body) {
    const brief = parseBrief(body.brief, owner);
    await useQuota(owner, "generate");
    const created_at = new Date().toISOString();
    const start = localDate(created_at, brief.country);
    const deadline = Date.now() + AI_BUDGET_MS;
    const parts = await Promise.all(chunk(planSlots(brief.duration_days, brief.channels)).map((slots, i) =>
      askGemini(
        planPrompt(brief, slots, start, i === 0), planSchema(i === 0),
        (out) => normPlan(out, slots, brief.channels, i === 0), deadline,
      )
    ));
    const camp = await must(
      db.from("campaigns").insert({ ...brief, strategy: parts[0].strategy, owner_hash: owner, created_at })
        .select("id").single(),
      "Could not save",
    );
    const items = parts.flatMap((p) => p.posts).map((p) => ({
      ...p, campaign_id: camp.id, post_date: addDays(start, p.day - 1), status: "draft",
    }));
    const saved = await db.from("items").insert(items);
    if (saved.error) {
      console.error(saved.error);
      await db.from("campaigns").delete().eq("id", camp.id);
      throw new Fail("Could not save", 500);
    }
    return await campaignReply(owner, camp.id);
  },

  async list(owner) {
    return await must(
      db.from("campaigns").select("id, product_name, business, goal, country, duration_days, created_at")
        .eq("owner_hash", owner).order("created_at", { ascending: false }).limit(50),
    ) ?? [];
  },

  get: (owner, body) => campaignReply(owner, body.id),

  async update(owner, body) {
    const item = await findItem(owner, body.id);
    const start = localDate(item.campaigns.created_at, item.campaigns.country);
    const patch = parsePatch(body, start, new Date().toISOString());
    const row = await must(db.from("items").update(patch).eq("id", item.id).select("*").single(), "Could not save");
    return publicItem(row);
  },

  async delete_item(owner, body) {
    const item = await findItem(owner, body.id);
    await must(db.from("items").delete().eq("id", item.id), "Could not delete");
    return { ok: true };
  },

  async delete_campaign(owner, body) {
    const camp = await findCampaign(owner, body.id);
    await must(db.from("campaigns").delete().eq("id", camp.id).eq("owner_hash", owner), "Could not delete");
    // keep the photo if another plan of this owner still uses it
    if (camp.photo_path?.startsWith(`${owner}/`)) {
      const others = await must(
        db.from("campaigns").select("id").eq("owner_hash", owner).eq("photo_path", camp.photo_path).limit(1),
      );
      if (!others?.length) {
        const { error } = await db.storage.from(BUCKET).remove([camp.photo_path]);
        if (error) console.error("Photo not removed", error);
      }
    }
    return { ok: true };
  },

  async feedback(owner, body) {
    const said = text(body.text, 2000, "what happened");
    const camp = await findCampaign(owner, body.id);
    const today = localDate(new Date(), camp.country);
    // deno-lint-ignore no-explicit-any
    const open = (camp.items as any[]).filter((i) => i.status === "draft" && i.post_date >= today)
      .sort((a, b) => a.post_date.localeCompare(b.post_date))
      .map((i, n) => ({ ...i, ref: n + 1 }));
    if (!open.length) throw new Fail("There are no upcoming draft posts to change.");
    await useQuota(owner, "feedback");
    const deadline = Date.now() + AI_BUDGET_MS;
    const groups = chunk(open);
    const results = await Promise.all(groups.map((posts) =>
      askGemini(
        rewritePrompt(camp, posts, said), REWRITE_SCHEMA,
        (out) => normRewrite(out, posts.map((p) => p.ref)), deadline,
      )
    ));
    // the status filter leaves alone anything marked ready or posted while the AI was working
    await Promise.all(groups.flatMap((posts, g) =>
      posts.map((post, i) =>
        must(
          db.from("items").update(results[g].posts[i]).eq("id", post.id).eq("campaign_id", camp.id).eq("status", "draft"),
          "Could not save",
        )
      )
    ));
    return {
      ...await campaignReply(owner, camp.id),
      feedback_note: results[0].note || "I updated your upcoming draft posts using what you told me.",
    };
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    if (req.method !== "POST") throw new Fail("Use POST", 405);
    if (Number(req.headers.get("content-length") ?? 0) > 7_000_000) throw new Fail("That is too big to send.", 413);
    const body: Body = await req.json().catch(() => null) ?? {};
    const owner = await ownerOf(req, body.owner);
    if (!Object.hasOwn(actions, body.action)) throw new Fail("Unknown action");
    return reply(await actions[body.action](owner, body));
  } catch (e) {
    if (e instanceof Fail) return reply({ error: e.message }, e.status);
    console.error(e);
    return reply({ error: "Something went wrong" }, 500);
  }
});
