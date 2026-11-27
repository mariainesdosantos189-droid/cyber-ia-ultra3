import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { generateMessage } from "@lovable.dev/ai-gateway";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { DEFAULT_AI_SETTINGS, hojeBelem, mergeConversationTurns } from "./cyber";

const CYBER_SYSTEM_PROMPT = `Você é a CYBER AI, assistente de cibersegurança defensiva da plataforma CYBER AI. Ajude com proteção de contas e dispositivos, análise de mensagens, links e golpes suspeitos, conscientização, engenharia social ética para treinamento autorizado, simulações educativas de phishing sem captura de credenciais reais, OSINT dentro da lei e da privacidade, e boas práticas de segurança. Não ajude a roubar credenciais, invadir sistemas, criar malware, aplicar golpes ou violar a privacidade de terceiros; recuse com educação e ofereça uma alternativa defensiva. Responda em português do Brasil, de forma clara e objetiva. Se faltar contexto, peça o que for necessário. Não invente fatos nem fontes.`;

function createPublicServerClient() {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Missing backend configuration");
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(
          typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
        );
        if (init?.headers) {
          new Headers(init.headers).forEach((v, k) => headers.set(k, v));
        }
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

export const adminLoginFn = createServerFn({ method: "POST" })
  .inputValidator((input: { username: string; password: string }) => ({
    username: String(input.username ?? "").trim().toLowerCase(),
    password: String(input.password ?? ""),
  }))
  .handler(async ({ data }) => {
    const fail = { ok: false as const, error: "Usuário ou senha inválidos." };
    if (
      !data.username ||
      !data.password ||
      data.username.length > 120 ||
      data.password.length > 256
    ) {
      return fail;
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let email: string | null = null;
    let resolvedUserId: string | null = null;

    if (data.username.includes("@")) {
      const { data: prof } = await supabaseAdmin
        .from("profiles")
        .select("id, email")
        .ilike("email", data.username)
        .maybeSingle();
      if (prof) {
        email = prof.email;
        resolvedUserId = prof.id;
      }
    } else {
      const { data: row } = await supabaseAdmin
        .from("admin_logins")
        .select("user_id")
        .eq("username", data.username)
        .maybeSingle();
      if (row) {
        resolvedUserId = row.user_id;
        const { data: userResp } = await supabaseAdmin.auth.admin.getUserById(row.user_id);
        email = userResp?.user?.email ?? null;
      }
    }

    if (!email || !resolvedUserId) return fail;

    const authClient = createPublicServerClient();
    const { data: signInData, error: signInErr } = await authClient.auth.signInWithPassword({
      email,
      password: data.password,
    });
    if (signInErr || !signInData.session) return fail;

    const [{ data: roleRow }, { data: profile }] = await Promise.all([
      supabaseAdmin
        .from("user_roles")
        .select("role")
        .eq("user_id", resolvedUserId)
        .eq("role", "admin")
        .maybeSingle(),
      supabaseAdmin
        .from("profiles")
        .select("approval_status")
        .eq("id", resolvedUserId)
        .maybeSingle(),
    ]);

    if (!roleRow || profile?.approval_status !== "APROVADO") return fail;

    return {
      ok: true as const,
      access_token: signInData.session.access_token,
      refresh_token: signInData.session.refresh_token,
    };
  });

async function callGatewayClaude(
  model: string,
  turns: { role: "user" | "assistant"; content: string }[],
): Promise<string | null> {
  const normalized =
    model === "claude-haiku-5-5" || model === "anthropic/claude-haiku-4-5"
      ? "anthropic/claude-haiku-4-5"
      : model === "claude-sonnet-5-5" || model === "anthropic/claude-sonnet-5"
        ? "anthropic/claude-sonnet-5"
        : model === "claude-opus-5-5" || model === "anthropic/claude-opus-5-5"
          ? "anthropic/claude-opus-5-5"
          : null;
  if (!normalized) return null;

  const response =
    normalized === "anthropic/claude-haiku-4-5"
      ? await generateMessage({
          model: "anthropic/claude-haiku-4-5",
          max_tokens: 1500,
          system: CYBER_SYSTEM_PROMPT,
          messages: turns,
        })
      : normalized === "anthropic/claude-sonnet-5"
        ? await generateMessage({
            model: "anthropic/claude-sonnet-5",
            max_tokens: 1500,
            system: CYBER_SYSTEM_PROMPT,
            messages: turns,
          })
        : await generateMessage({
            model: "anthropic/claude-opus-5-5",
            max_tokens: 1500,
            system: CYBER_SYSTEM_PROMPT,
            messages: turns,
          });

  const blocks = response.content ?? [];
  const text = blocks
    .filter((b): b is { type: "text"; text: string } => b.type === "text" && "text" in b)
    .map((b) => b.text)
    .join("\n")
    .trim();
  return text || null;
}

export const triggerAiReplyFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { conversationId: string; messageId: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: settingsRows } = await supabaseAdmin.from("app_settings").select("key,value");
    const cfg = Object.fromEntries((settingsRows ?? []).map((r) => [r.key, r.value]));
    if (cfg["ai_mode"] !== "auto") return { status: "manual" as const };

    const { data: conv } = await supabaseAdmin
      .from("conversations")
      .select("id, user_id")
      .eq("id", data.conversationId)
      .maybeSingle();
    if (!conv || conv.user_id !== context.userId) return { status: "ignored" as const };

    const { data: lastMsg } = await supabaseAdmin
      .from("messages")
      .select("id")
      .eq("conversation_id", data.conversationId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (lastMsg?.id !== data.messageId) return { status: "superseded" as const };

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("plan, approval_status, subscription_status, sub_due, blocked")
      .eq("id", context.userId)
      .maybeSingle();
    const today = hojeBelem();
    if (
      !profile ||
      profile.approval_status !== "APROVADO" ||
      profile.blocked ||
      profile.subscription_status !== "ATIVO" ||
      !profile.sub_due ||
      profile.sub_due < today
    ) {
      return { status: "no_access" as const };
    }

    const insertAi = (content: string) =>
      supabaseAdmin.from("messages").insert({
        conversation_id: data.conversationId,
        sender_id: null,
        sender_type: "ia",
        content,
      });

    const since = new Date(Date.now() - 3_600_000).toISOString();
    const { data: userConvs } = await supabaseAdmin
      .from("conversations")
      .select("id")
      .eq("user_id", context.userId);
    const convIds = (userConvs ?? []).map((c) => c.id);
    const { count } = await supabaseAdmin
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("sender_type", "ia")
      .in("conversation_id", convIds)
      .gte("created_at", since);
    const hourlyLimit = Number(cfg["ai_limit_hour"] ?? DEFAULT_AI_SETTINGS.ai_limit_hour);
    if ((count ?? 0) >= hourlyLimit) {
      await insertAi("Você atingiu o limite de respostas por hora. Tente novamente mais tarde.");
      return { status: "limit" as const };
    }

    const { data: hist } = await supabaseAdmin
      .from("messages")
      .select("sender_type, content")
      .eq("conversation_id", data.conversationId)
      .order("created_at", { ascending: false })
      .limit(20);
    const turns = mergeConversationTurns([...(hist ?? [])].reverse());
    if (turns.length === 0) return { status: "empty" as const };

    const selectedModel =
      profile.plan === "PRO_V3"
        ? (cfg["model_pro"] ?? DEFAULT_AI_SETTINGS.model_pro)
        : profile.plan === "INTERMEDIARIO"
          ? (cfg["model_advanced"] ?? DEFAULT_AI_SETTINGS.model_advanced)
          : (cfg["model_basic"] ?? DEFAULT_AI_SETTINGS.model_basic);

    try {
      let replyText: string | null = await callGatewayClaude(selectedModel, turns);
      if (!replyText && selectedModel.includes("/") && !selectedModel.startsWith("anthropic/")) {
        const nvidiaKey = process.env["NVIDIA_API_KEY"];
        if (nvidiaKey) {
          const r = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${nvidiaKey}`,
              "content-type": "application/json",
            },
            body: JSON.stringify({
              model: selectedModel,
              messages: [{ role: "system", content: CYBER_SYSTEM_PROMPT }, ...turns],
              temperature: 0.7,
              top_p: 0.95,
              max_tokens: 2048,
              stream: false,
              chat_template_kwargs: { enable_thinking: false },
            }),
          });
          if (r.ok) {
            const j = (await r.json()) as {
              choices?: { message?: { content?: string } }[];
            };
            replyText = String(j.choices?.[0]?.message?.content ?? "").trim() || null;
          }
        }
      } else if (!replyText) {
        const anthropicKey = process.env["ANTHROPIC_API_KEY"];
        if (anthropicKey) {
          const r = await fetch("https://api.anthropic.com/v1/messages", {
            method: "POST",
            headers: {
              "x-api-key": anthropicKey,
              "anthropic-version": "2023-06-01",
              "content-type": "application/json",
            },
            body: JSON.stringify({
              model: selectedModel,
              max_tokens: 1500,
              system: CYBER_SYSTEM_PROMPT,
              messages: turns,
            }),
          });
          if (r.ok) {
            const j = (await r.json()) as {
              content?: { type: string; text?: string }[];
            };
            replyText =
              (j.content ?? [])
                .filter((b) => b.type === "text" && typeof b.text === "string")
                .map((b) => b.text ?? "")
                .join("\n")
                .trim() || null;
          }
        }
      }

      if (!replyText) return { status: "unavailable" as const };
      await insertAi(replyText);
      return { status: "replied" as const };
    } catch (err) {
      console.error("[triggerAiReplyFn] AI generation error:", err);
      return { status: "error" as const };
    }
  });