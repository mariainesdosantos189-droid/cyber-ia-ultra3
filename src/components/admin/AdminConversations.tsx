import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { CONV_STATUS_LABELS, DEEPHAT_URL, formatDateTimeBR } from "@/lib/cyber";

type ConvItem = Tables<"conversations"> & {
  cli: { name: string; email: string; plan: string | null } | null;
  messages: { content: string; created_at: string; sender_type: string }[];
};

const FILTERS = [
  ["", "Todas"],
  ["NOVA", "Novas"],
  ["PENDENTE", "Pendentes"],
  ["EM_ATENDIMENTO", "Em atendimento"],
  ["RESPONDIDA", "Respondidas"],
] as const;

export function AdminConversations({
  adminId,
  replyMode,
  refreshKey,
}: {
  adminId: string;
  replyMode: boolean;
  refreshKey: number;
}) {
  const [filter, setFilter] = useState("");
  const [rows, setRows] = useState<ConvItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Tables<"messages">[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const loadList = useCallback(async () => {
    let q = supabase
      .from("conversations")
      .select("*, cli:profiles!conversations_user_id_fkey(name, email, plan), messages(content, created_at, sender_type)")
      .order("updated_at", { ascending: false });
    if (replyMode && filter) q = q.eq("status", filter);
    const { data } = await q;
    setRows((data as unknown as ConvItem[] | null) ?? []);
  }, [filter, replyMode]);

  useEffect(() => {
    void loadList();
  }, [loadList, refreshKey]);

  const selectedConv = rows.find((r) => r.id === selectedId) ?? null;

  const loadDetail = useCallback(
    async (conv: ConvItem) => {
      if (replyMode && (conv.status === "NOVA" || conv.status === "PENDENTE")) {
        await supabase
          .from("conversations")
          .update({ status: "EM_ATENDIMENTO", assigned_admin_id: adminId })
          .eq("id", conv.id);
      }
      const { data: ms } = await supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", conv.id)
        .order("created_at", { ascending: true });
      setMessages(ms ?? []);
      await supabase
        .from("messages")
        .update({ read_at: new Date().toISOString() })
        .eq("conversation_id", conv.id)
        .eq("sender_type", "cliente")
        .is("read_at", null);
    },
    [adminId, replyMode],
  );

  useEffect(() => {
    if (selectedConv) void loadDetail(selectedConv);
    else setMessages([]);
  }, [selectedConv?.id, loadDetail, refreshKey]);

  const lastClientMsg = [...messages].filter((m) => m.sender_type === "cliente").pop();

  const handleCopyQuestion = async () => {
    if (!lastClientMsg) return;
    try {
      await navigator.clipboard.writeText(lastClientMsg.content);
      setCopiedId(lastClientMsg.id);
      toast.success("Pergunta copiada.");
    } catch {
      toast.error("Não foi possível copiar.");
    }
  };

  const handleSendReply = async () => {
    if (!selectedConv) return;
    const text = (drafts[selectedConv.id] ?? "").trim();
    if (!text) return;
    setSending(true);
    const { error } = await supabase.from("messages").insert({
      conversation_id: selectedConv.id,
      sender_id: adminId,
      sender_type: "admin",
      content: text,
    });
    setSending(false);
    if (error) {
      toast.error("Falha ao enviar a resposta.");
      return;
    }
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[selectedConv.id];
      return next;
    });
    toast.success("Resposta enviada ao cliente.");
    await Promise.all([loadList(), loadDetail(selectedConv)]);
  };

  return (
    <div>
      <h2 className="mb-3 text-lg font-bold tracking-[0.08em]">
        {replyMode ? "CAIXA DE ENTRADA" : "CONVERSAS"}
      </h2>
      {replyMode && (
        <div className="mb-3 flex flex-wrap gap-2">
          {FILTERS.map(([k, label]) => (
            <button
              key={k || "all"}
              type="button"
              className={filter === k ? "cyber-btn cyber-btn-active px-3 py-1.5 text-xs" : "cyber-btn px-3 py-1.5 text-xs"}
              onClick={() => { setFilter(k); setSelectedId(null); }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[340px_1fr]">
        <div className="space-y-1.5">
          {rows.map((c) => {
            const last = c.messages
              .filter((m) => m.sender_type === "cliente")
              .sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
              .pop();
            return (
              <div
                key={c.id}
                role="button"
                tabIndex={0}
                className={selectedId === c.id ? "cyber-list-item cyber-list-item-active" : "cyber-list-item"}
                onClick={() => setSelectedId(c.id)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setSelectedId(c.id); }}
              >
                <div className="text-sm font-bold">
                  {c.cli?.name ?? "Cliente"} · {c.cli?.plan ?? "sem plano"}
                </div>
                <div className="text-xs text-muted-foreground">
                  {c.cli?.email} · {CONV_STATUS_LABELS[c.status] ?? c.status} · {formatDateTimeBR(c.updated_at)}
                </div>
                {last && <div className="mt-1 truncate text-xs text-foreground/80">{last.content.slice(0, 90)}</div>}
              </div>
            );
          })}
          {rows.length === 0 && <p className="text-sm text-cyber-gold">Nenhuma conversa.</p>}
        </div>
        <div>
          {selectedConv && (
            <div className="space-y-3">
              <h3 className="text-base font-bold tracking-[0.06em]">
                {selectedConv.cli?.name} — {selectedConv.cli?.email}
              </h3>
              <div className="cyber-card flex max-h-[420px] flex-col gap-2.5 overflow-auto p-4">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    title={formatDateTimeBR(m.created_at)}
                    className={m.sender_type === "admin" ? "cyber-bubble cyber-bubble-me" : "cyber-bubble cyber-bubble-them"}
                  >
                    {m.sender_type === "ia" ? `🤖 IA: ${m.content}` : m.content}
                  </div>
                ))}
              </div>
              {replyMode && lastClientMsg && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="cyber-btn px-3 py-2 text-xs" onClick={handleCopyQuestion}>
                      {copiedId === lastClientMsg.id ? "COPIADO ✓" : "📋 COPIAR PERGUNTA"}
                    </button>
                    <a href={DEEPHAT_URL} target="_blank" rel="noopener noreferrer" className="cyber-btn cyber-btn-gold px-3 py-2 text-xs">
                      🌐 ABRIR DEEPHAT
                    </a>
                  </div>
                  <label htmlFor="admin-resp" className="block text-xs text-muted-foreground">
                    COLE A RESPOSTA DO DEEPHAT AQUI
                  </label>
                  <textarea
                    id="admin-resp"
                    rows={6}
                    className="cyber-input"
                    value={drafts[selectedConv.id] ?? ""}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [selectedConv.id]: e.target.value }))}
                  />
                  <button type="button" disabled={sending} className="cyber-btn cyber-btn-primary" onClick={handleSendReply}>
                    🚀 ENVIAR RESPOSTA AO CLIENTE
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}