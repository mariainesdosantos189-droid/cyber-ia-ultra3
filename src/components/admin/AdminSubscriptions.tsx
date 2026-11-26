import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import {
  PLAN_CODES,
  computeAccessStatusLabel,
  formatCurrencyBRL,
  formatDateBR,
  formatDateTimeBR,
  hojeBelem,
} from "@/lib/cyber";

type PaymentWithBy = Tables<"payments"> & { by: { name: string } | null };
type ActivityWithBy = Tables<"activity_log"> & { by: { name: string } | null };

export function AdminSubscriptions({
  adminIds,
  refreshKey,
}: {
  adminIds: Set<string>;
  refreshKey: number;
}) {
  const [notifications, setNotifications] = useState<Tables<"notifications">[]>([]);
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [results, setResults] = useState<Tables<"profiles">[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [payments, setPayments] = useState<PaymentWithBy[]>([]);
  const [activities, setActivities] = useState<ActivityWithBy[]>([]);

  const [showRenew, setShowRenew] = useState(false);
  const [showBlock, setShowBlock] = useState(false);
  const [blockReason, setBlockReason] = useState("");
  const [renPlan, setRenPlan] = useState("BASIC");
  const [renDue, setRenDue] = useState("");
  const [renAmount, setRenAmount] = useState("");
  const [renNote, setRenNote] = useState("");
  const [renConfirmed, setRenConfirmed] = useState(false);

  const [cfgPlan, setCfgPlan] = useState("");
  const [cfgStart, setCfgStart] = useState("");
  const [cfgDue, setCfgDue] = useState("");
  const [cfgStatus, setCfgStatus] = useState("");

  const loadNotifications = useCallback(async () => {
    await supabase.rpc("admin_check_expiry");
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .is("read_at", null)
      .order("created_at", { ascending: false })
      .limit(20);
    setNotifications(data ?? []);
  }, []);

  const searchClients = useCallback(
    async (term: string) => {
      if (!term) {
        setResults([]);
        return;
      }
      const safe = term.replace(/[%_]/g, "");
      const { data } = await supabase
        .from("profiles")
        .select("*")
        .ilike("email", `%${safe}%`)
        .limit(30);
      setResults((data ?? []).filter((p) => !adminIds.has(p.id)));
    },
    [adminIds],
  );

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications, refreshKey]);

  useEffect(() => {
    void searchClients(submittedQuery);
  }, [submittedQuery, searchClients, refreshKey]);

  const selected = results.find((r) => r.id === selectedId) ?? null;

  const loadHistory = useCallback(async (userId: string) => {
    const [{ data: pg }, { data: ac }] = await Promise.all([
      supabase
        .from("payments")
        .select("*, by:profiles!payments_confirmed_by_fkey(name)")
        .eq("user_id", userId)
        .order("confirmed_at", { ascending: false }),
      supabase
        .from("activity_log")
        .select("*, by:profiles!activity_log_actor_id_fkey(name)")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(60),
    ]);
    setPayments((pg as unknown as PaymentWithBy[] | null) ?? []);
    setActivities((ac as unknown as ActivityWithBy[] | null) ?? []);
  }, []);

  useEffect(() => {
    if (!selected) {
      setPayments([]);
      setActivities([]);
      return;
    }
    setRenPlan(selected.plan ?? "BASIC");
    setCfgPlan(selected.plan ?? "");
    setCfgStart(selected.sub_start ?? "");
    setCfgDue(selected.sub_due ?? "");
    setCfgStatus("");
    setShowBlock(false);
    setShowRenew(false);
    void loadHistory(selected.id);
  }, [selected?.id, loadHistory]);

  const refreshAll = async () => {
    await Promise.all([loadNotifications(), searchClients(submittedQuery)]);
    if (selectedId) await loadHistory(selectedId);
  };

  const handleBlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const { error } = await supabase.rpc("admin_block", {
      p_user: selected.id,
      ...(blockReason.trim() ? { p_reason: blockReason.trim() } : {}),
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Cliente bloqueado.");
    setBlockReason("");
    setShowBlock(false);
    await refreshAll();
  };

  const handleUnblock = async () => {
    if (!selected) return;
    const { error } = await supabase.rpc("admin_unblock", { p_user: selected.id });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Bloqueio removido.");
    await refreshAll();
  };

  const handleRenew = async (unblock: boolean) => {
    if (!selected) return;
    if (!renConfirmed) {
      toast.error("Marque a confirmação do pagamento.");
      return;
    }
    if (!renDue) {
      toast.error("Informe a nova data de vencimento.");
      return;
    }
    const { data, error } = await supabase.rpc("admin_renew", {
      p_user: selected.id,
      p_plan: renPlan,
      p_due: renDue,
      ...(renAmount ? { p_amount: Number(renAmount) } : {}),
      ...(renNote.trim() ? { p_note: renNote.trim() } : {}),
      p_unblock: unblock,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    if (data === "BLOQUEIO_ADMINISTRATIVO_ATIVO") {
      toast.warning("Renovado, mas ainda há bloqueio administrativo. Use DESBLOQUEAR CLIENTE.");
    } else {
      toast.success("Renovação confirmada.");
    }
    setRenConfirmed(false);
    setRenNote("");
    setRenAmount("");
    setShowRenew(false);
    await refreshAll();
  };

  const handleSaveConfig = async () => {
    if (!selected) return;
    const { error } = await supabase.rpc("admin_set_subscription", {
      p_user: selected.id,
      p_plan: cfgPlan || (null as unknown as string),
      p_status: cfgStatus || (null as unknown as string),
      p_start: cfgStart || (null as unknown as string),
      p_due: cfgDue || (null as unknown as string),
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Configuração salva.");
    await refreshAll();
  };

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold tracking-[0.08em]">GERENCIAMENTO DE ASSINATURAS</h2>

      {notifications.length > 0 && (
        <div className="cyber-card space-y-2 p-4">
          <div className="text-sm font-bold">🔔 NOTIFICAÇÕES ({notifications.length})</div>
          {notifications.map((n) => (
            <div key={n.id} className="text-xs text-muted-foreground">
              {formatDateTimeBR(n.created_at)} · {n.message}
            </div>
          ))}
          <button
            type="button"
            className="cyber-btn px-3 py-1.5 text-xs"
            onClick={async () => {
              await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
              await loadNotifications();
            }}
          >
            MARCAR COMO LIDAS
          </button>
        </div>
      )}

      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setSubmittedQuery(query.trim());
          setSelectedId(null);
        }}
      >
        <input
          type="search"
          placeholder="Pesquisar pelo e-mail do cliente"
          aria-label="E-mail do cliente"
          className="cyber-input min-w-[220px] flex-1"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="submit" className="cyber-btn cyber-btn-primary">BUSCAR</button>
      </form>

      {submittedQuery && (
        <div className="space-y-1.5">
          {results.map((p) => (
            <div
              key={p.id}
              role="button"
              tabIndex={0}
              className={selectedId === p.id ? "cyber-list-item cyber-list-item-active" : "cyber-list-item"}
              onClick={() => setSelectedId(p.id)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setSelectedId(p.id); }}
            >
              <div className="text-sm font-bold">{p.name}</div>
              <div className="text-xs text-muted-foreground">{p.email}</div>
            </div>
          ))}
          {results.length === 0 && <p className="text-sm text-cyber-gold">Nenhum cliente encontrado.</p>}
        </div>
      )}

      {selected && (
        <div className="cyber-card space-y-4 p-5">
          <h3 className="text-base font-bold">{selected.name}</h3>
          <div className="grid grid-cols-1 gap-1.5 text-sm sm:grid-cols-2">
            <div>E-mail: {selected.email}</div>
            <div>Plano contratado: {selected.plan ?? "—"}</div>
            <div>Início da assinatura: {formatDateBR(selected.sub_start)}</div>
            <div>Vencimento: {formatDateBR(selected.sub_due)}</div>
            <div>Status da assinatura: {selected.blocked ? "BLOQUEADO" : selected.subscription_status.replaceAll("_", " ")}</div>
            <div>Status de acesso: {computeAccessStatusLabel(selected)}</div>
          </div>
          {selected.blocked && (
            <p className="text-sm text-cyber-gold">
              Motivo do bloqueio: {selected.block_reason || "não informado"}
              {selected.blocked_at ? ` · ${formatDateTimeBR(selected.blocked_at)}` : ""}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button type="button" className="cyber-btn cyber-btn-danger px-3 py-2 text-xs" onClick={() => setShowBlock((v) => !v)}>
              🔒 BLOQUEAR CLIENTE
            </button>
            <button type="button" className="cyber-btn cyber-btn-gold px-3 py-2 text-xs" onClick={handleUnblock}>
              🔓 DESBLOQUEAR CLIENTE
            </button>
            <button type="button" className="cyber-btn cyber-btn-primary px-3 py-2 text-xs" onClick={() => setShowRenew((v) => !v)}>
              💳 RENOVAR ASSINATURA
            </button>
          </div>

          {showBlock && (
            <form onSubmit={handleBlock} className="cyber-card space-y-2.5 p-4">
              <div className="text-xs font-bold text-destructive">CONFIRMAR BLOQUEIO IMEDIATO</div>
              <input className="cyber-input" maxLength={300} placeholder="Motivo do bloqueio (opcional)" value={blockReason} onChange={(e) => setBlockReason(e.target.value)} />
              <button type="submit" className="cyber-btn cyber-btn-danger px-3 py-2 text-xs">CONFIRMAR BLOQUEIO</button>
            </form>
          )}

          {showRenew && (
            <div className="cyber-card space-y-2.5 p-4">
              <div className="text-xs font-bold">RENOVAÇÃO MANUAL</div>
              <label className="block text-xs text-muted-foreground">Plano renovado</label>
              <select className="cyber-input" value={renPlan} onChange={(e) => setRenPlan(e.target.value)}>
                {PLAN_CODES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <label className="block text-xs text-muted-foreground">Nova data de vencimento</label>
              <input type="date" min={hojeBelem()} className="cyber-input" value={renDue} onChange={(e) => setRenDue(e.target.value)} />
              <label className="block text-xs text-muted-foreground">Valor</label>
              <input type="number" step="0.01" min="0" placeholder="Valor recebido (opcional)" className="cyber-input" value={renAmount} onChange={(e) => setRenAmount(e.target.value)} />
              <label className="block text-xs text-muted-foreground">Observação</label>
              <input maxLength={200} placeholder="Observação (opcional)" className="cyber-input" value={renNote} onChange={(e) => setRenNote(e.target.value)} />
              <label className="flex items-center gap-2 pt-1 text-xs text-foreground">
                <input type="checkbox" checked={renConfirmed} onChange={(e) => setRenConfirmed(e.target.checked)} />
                Confirmo manualmente que recebi o pagamento diretamente do cliente
              </label>
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" className="cyber-btn cyber-btn-primary px-3 py-2 text-xs" onClick={() => handleRenew(false)}>CONFIRMAR RENOVAÇÃO</button>
                <button type="button" className="cyber-btn cyber-btn-gold px-3 py-2 text-xs" onClick={() => handleRenew(true)}>✅ CONFIRMAR PAGAMENTO E DESBLOQUEAR</button>
              </div>
            </div>
          )}

          <div className="cyber-card space-y-2.5 p-4">
            <div className="text-xs font-bold">CONFIGURAR ASSINATURA</div>
            <div className="text-xs text-muted-foreground">Para ativar, use RENOVAR ASSINATURA (exige confirmação do pagamento).</div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">Plano</label>
                <select className="cyber-input" value={cfgPlan} onChange={(e) => setCfgPlan(e.target.value)}>
                  <option value="">— sem plano —</option>
                  {PLAN_CODES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">Status do pagamento</label>
                <select className="cyber-input" value={cfgStatus} onChange={(e) => setCfgStatus(e.target.value)}>
                  <option value="">— manter status —</option>
                  <option value="AGUARDANDO_PAGAMENTO">AGUARDANDO_PAGAMENTO</option>
                  <option value="VENCIDO">VENCIDO</option>
                  <option value="CANCELADO">CANCELADO</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">Início</label>
                <input type="date" className="cyber-input" value={cfgStart} onChange={(e) => setCfgStart(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">Vencimento</label>
                <input type="date" className="cyber-input" value={cfgDue} onChange={(e) => setCfgDue(e.target.value)} />
              </div>
            </div>
            <button type="button" className="cyber-btn px-3 py-2 text-xs" onClick={handleSaveConfig}>SALVAR CONFIGURAÇÃO</button>
          </div>

          <div>
            <h4 className="mb-2 text-sm font-bold tracking-[0.06em]">HISTÓRICO DE PAGAMENTOS</h4>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="p-2">Data</th><th className="p-2">Plano</th><th className="p-2">Valor</th><th className="p-2">Vencimento</th><th className="p-2">Confirmado por</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((x) => (
                    <tr key={x.id} className="border-b border-border">
                      <td className="p-2">{formatDateTimeBR(x.confirmed_at)}</td>
                      <td className="p-2">{x.plan}</td>
                      <td className="p-2">{formatCurrencyBRL(x.amount)}</td>
                      <td className="p-2">{formatDateBR(x.period_due)}</td>
                      <td className="p-2">{x.by?.name ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h4 className="mb-2 text-sm font-bold tracking-[0.06em]">HISTÓRICO ADMINISTRATIVO</h4>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="p-2">Data</th><th className="p-2">Evento</th><th className="p-2">Detalhe</th><th className="p-2">Responsável</th>
                  </tr>
                </thead>
                <tbody>
                  {activities.map((x) => (
                    <tr key={x.id} className="border-b border-border">
                      <td className="p-2">{formatDateTimeBR(x.created_at)}</td>
                      <td className="p-2">{x.kind}</td>
                      <td className="p-2">{x.detail ?? ""}</td>
                      <td className="p-2">{x.by?.name ?? "sistema"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}