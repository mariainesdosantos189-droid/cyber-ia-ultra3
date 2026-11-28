import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { formatDateTimeBR } from "@/lib/cyber";
import { adminLoginFn } from "@/lib/cyber.functions";
import { CyberRobot } from "@/components/CyberRobot";
import { AdminConversations } from "./AdminConversations";
import { AdminSettings } from "./AdminSettings";
import { AdminSubscriptions } from "./AdminSubscriptions";

type AdminTab = "dash" | "inbox" | "convs" | "cli" | "apr" | "sub" | "cfg";

const NAV_ITEMS: readonly [AdminTab, string][] = [
  ["dash", "Dashboard"],
  ["inbox", "Caixa de entrada"],
  ["convs", "Conversas"],
  ["cli", "Clientes"],
  ["apr", "Aprovação de cadastros"],
  ["sub", "Gerenciamento de assinaturas"],
  ["cfg", "Configurações"],
];

export function AdminPanel() {
  const [loading, setLoading] = useState(true);
  const [admin, setAdmin] = useState<Tables<"profiles"> | null>(null);
  const [adminIds, setAdminIds] = useState<Set<string>>(new Set());
  const [tab, setTab] = useState<AdminTab>("dash");
  const [refreshKey, setRefreshKey] = useState(0);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginMsg, setLoginMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [kpis, setKpis] = useState<number[]>([0, 0, 0, 0, 0, 0, 0]);
  const [clients, setClients] = useState<Tables<"profiles">[]>([]);
  const [aprFilter, setAprFilter] = useState("PENDENTE");
  const [aprClients, setAprClients] = useState<Tables<"profiles">[]>([]);
  const [aprLogs, setAprLogs] = useState<Record<string, string>>({});

  const doAdminLogin = useServerFn(adminLoginFn);

  const boot = useCallback(async () => {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setAdmin(null);
        setLoading(false);
        return;
      }
      const [{ data: profile }, { data: roles }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase.from("user_roles").select("user_id, role"),
      ]);
      const admSet = new Set((roles ?? []).filter((r) => r.role === "admin").map((r) => r.user_id));
      if (!profile || !admSet.has(user.id) || profile.approval_status !== "APROVADO") {
        await supabase.auth.signOut().catch(() => {});
        setAdmin(null);
        setLoginMsg("Acesso exclusivo do administrador.");
        setLoading(false);
        return;
      }
      setAdminIds(admSet);
      setAdmin(profile);
      setLoading(false);
    } catch {
      setAdmin(null);
      setLoginMsg("Não foi possível verificar a sessão. Tente entrar novamente.");
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void boot();
  }, [boot]);

  useEffect(() => {
    if (!admin) return;
    const ch = supabase
      .channel(`adm-${admin.id}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, (p) => {
        toast.info(`🔔 ${String((p.new as { message?: string }).message ?? "")}`);
        setRefreshKey((k) => k + 1);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (p) => {
        if ((p.new as { sender_type?: string }).sender_type === "cliente") {
          toast.info("📩 Nova mensagem de cliente");
          setRefreshKey((k) => k + 1);
        }
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "profiles" }, () => {
        toast.info("🆕 Novo cadastro pendente");
        setRefreshKey((k) => k + 1);
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [admin]);

  const loadClientsAndStats = useCallback(async () => {
    const [{ data: allProfiles }, { data: allConvs }] = await Promise.all([
      supabase.from("profiles").select("*").order("created_at", { ascending: false }),
      supabase.from("conversations").select("id, status"),
    ]);
    const onlyClients = (allProfiles ?? []).filter((p) => !adminIds.has(p.id));
    setClients(onlyClients);
    const convs = allConvs ?? [];
    setKpis([
      onlyClients.length,
      onlyClients.filter((p) => p.approval_status === "APROVADO").length,
      onlyClients.filter((p) => p.approval_status === "PENDENTE").length,
      onlyClients.filter((p) => p.approval_status === "SUSPENSO").length,
      convs.length,
      convs.filter((c) => c.status === "NOVA" || c.status === "PENDENTE").length,
      convs.filter((c) => c.status === "RESPONDIDA").length,
    ]);
  }, [adminIds]);

  const loadApprovals = useCallback(async () => {
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("approval_status", aprFilter)
      .order("created_at", { ascending: false });
    const list = (data ?? []).filter((p) => !adminIds.has(p.id));
    setAprClients(list);
    const ids = list.map((p) => p.id);
    if (ids.length === 0) {
      setAprLogs({});
      return;
    }
    const { data: appr } = await supabase
      .from("approvals")
      .select("user_id, status, created_at, by:profiles!approvals_approved_by_fkey(name)")
      .in("user_id", ids)
      .order("created_at", { ascending: false });
    const map: Record<string, string> = {};
    for (const row of (appr as unknown as { user_id: string; status: string; created_at: string; by: { name: string } | null }[] | null) ?? []) {
      if (!map[row.user_id] && row.by) {
        map[row.user_id] = `${row.status} por ${row.by.name} em ${formatDateTimeBR(row.created_at)}`;
      }
    }
    setAprLogs(map);
  }, [aprFilter, adminIds]);

  useEffect(() => {
    if (!admin) return;
    if (tab === "dash" || tab === "cli") void loadClientsAndStats();
    if (tab === "apr") void loadApprovals();
  }, [admin, tab, refreshKey, loadClientsAndStats, loadApprovals]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginMsg("");
    setSubmitting(true);
    try {
      const res = await doAdminLogin({ data: { username, password } });
      if (!res.ok) {
        setSubmitting(false);
        setLoginMsg(res.error);
        return;
      }
      const { error } = await supabase.auth.setSession({
        access_token: res.access_token,
        refresh_token: res.refresh_token,
      });
      setSubmitting(false);
      if (error) {
        setLoginMsg("Falha ao iniciar a sessão.");
        return;
      }
      setPassword("");
      await boot();
    } catch {
      setSubmitting(false);
      setLoginMsg("Não foi possível conectar ao servidor. Tente novamente.");
    }
  };

  const handleApprovalAction = async (userId: string, status: string) => {
    const { error } = await supabase.from("profiles").update({ approval_status: status }).eq("id", userId);
    if (error) {
      toast.error(`Erro: ${error.message}`);
      return;
    }
    toast.success(`Status atualizado para ${status}.`);
    await loadApprovals();
  };

  if (loading) {
    return <div className="cyber-bg-portal grid min-h-screen place-items-center text-sm text-muted-foreground">Carregando...</div>;
  }

  if (!admin) {
    return (
      <main className="cyber-bg-portal min-h-screen px-4 py-[8vh]">
        <CyberRobot className="portal-auth-robot" />
        <div className="portal-auth-form mx-auto max-w-[420px] p-6">
          <div className="mb-1 flex items-center justify-between">
            <div className="cyber-brand text-2xl">CYBER AI</div>
            <Link to="/" className="text-xs text-cyber-blue hover:underline">Início</Link>
          </div>
          <h2 className="mb-3 text-base font-bold tracking-[0.08em]">ADMINISTRAÇÃO</h2>
          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label htmlFor="a-user" className="mb-1 block text-xs text-muted-foreground">Nome de usuário ou e-mail</label>
              <input id="a-user" className="cyber-input" required autoComplete="username" maxLength={120} value={username} onChange={(e) => setUsername(e.target.value)} />
            </div>
            <div>
              <label htmlFor="a-pass" className="mb-1 block text-xs text-muted-foreground">Senha</label>
              <input id="a-pass" type="password" className="cyber-input" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <button type="submit" disabled={submitting} className="cyber-btn cyber-btn-primary">ENTRAR NO PAINEL</button>
          </form>
          {loginMsg && <p role="status" className="mt-3 text-sm text-cyber-gold">{loginMsg}</p>}
        </div>
      </main>
    );
  }

  const kpiLabels = [
    "Total de clientes",
    "Clientes aprovados",
    "Cadastros pendentes",
    "Clientes suspensos",
    "Total de conversas",
    "Mensagens pendentes (conversas)",
    "Mensagens respondidas (conversas)",
  ];

  return (
    <div className="cyber-bg-portal grid min-h-[100dvh] grid-cols-1 grid-rows-[auto_1fr] md:grid-cols-[260px_1fr] md:grid-rows-1">
      <aside className="border-b border-border p-3 md:border-b-0 md:border-r">
        <div className="cyber-brand text-xl">CYBER AI</div>
        <div className="text-xs text-muted-foreground">Painel administrativo</div>
        <CyberRobot className="portal-sidebar-robot" />
        <nav aria-label="Menu" className="mt-3 flex flex-row gap-1.5 overflow-x-auto pb-1 md:flex-col">
          {NAV_ITEMS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              className={tab === k ? "cyber-btn cyber-btn-active shrink-0 justify-start px-3 py-2 text-left text-xs" : "cyber-btn shrink-0 justify-start px-3 py-2 text-left text-xs"}
              onClick={() => setTab(k)}
            >
              {label}
            </button>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 overflow-auto p-4 md:p-6">
        {tab === "dash" && (
          <div>
            <h2 className="mb-4 text-lg font-bold tracking-[0.08em]">DASHBOARD</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {kpiLabels.map((label, i) => (
                <div key={label} className="cyber-card p-4">
                  <div className="text-3xl font-black text-cyber-blue">{kpis[i] ?? 0}</div>
                  <div className="mt-1 text-xs text-muted-foreground">{label}</div>
                </div>
              ))}
            </div>
          </div>
        )}
        {tab === "inbox" && <AdminConversations adminId={admin.id} replyMode refreshKey={refreshKey} />}
        {tab === "convs" && <AdminConversations adminId={admin.id} replyMode={false} refreshKey={refreshKey} />}
        {tab === "cli" && (
          <div>
            <h2 className="mb-3 text-lg font-bold tracking-[0.08em]">CLIENTES</h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="p-2">Nome</th><th className="p-2">E-mail</th><th className="p-2">Plano</th><th className="p-2">Cadastro</th><th className="p-2">Assinatura</th><th className="p-2">Data</th>
                  </tr>
                </thead>
                <tbody>
                  {clients.map((p) => (
                    <tr key={p.id} className="border-b border-border">
                      <td className="p-2">{p.name}</td><td className="p-2">{p.email}</td><td className="p-2">{p.plan ?? "—"}</td>
                      <td className="p-2">{p.approval_status}</td><td className="p-2">{p.subscription_status}</td><td className="p-2">{formatDateTimeBR(p.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {tab === "apr" && (
          <div>
            <h2 className="mb-3 text-lg font-bold tracking-[0.08em]">GERENCIAMENTO DE CADASTROS</h2>
            <div className="mb-3 flex flex-wrap gap-2">
              {(["PENDENTE", "APROVADO", "REJEITADO", "SUSPENSO"] as const).map((st) => (
                <button key={st} type="button" className={aprFilter === st ? "cyber-btn cyber-btn-active px-3 py-1.5 text-xs" : "cyber-btn px-3 py-1.5 text-xs"} onClick={() => setAprFilter(st)}>
                  {st}
                </button>
              ))}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="p-2">Nome</th><th className="p-2">E-mail</th><th className="p-2">Data</th><th className="p-2">Status</th><th className="p-2">Última decisão</th><th className="p-2">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {aprClients.map((p) => (
                    <tr key={p.id} className="border-b border-border">
                      <td className="p-2">{p.name}</td><td className="p-2">{p.email}</td><td className="p-2">{formatDateTimeBR(p.created_at)}</td>
                      <td className="p-2">{p.approval_status}</td><td className="p-2">{aprLogs[p.id] ?? "—"}</td>
                      <td className="p-2">
                        <div className="flex flex-wrap gap-1.5">
                          {p.approval_status !== "APROVADO" && <button type="button" className="cyber-btn cyber-btn-primary px-2.5 py-1 text-[0.7rem]" onClick={() => handleApprovalAction(p.id, "APROVADO")}>APROVAR</button>}
                          {p.approval_status !== "REJEITADO" && <button type="button" className="cyber-btn cyber-btn-danger px-2.5 py-1 text-[0.7rem]" onClick={() => handleApprovalAction(p.id, "REJEITADO")}>REJEITAR</button>}
                          {p.approval_status !== "SUSPENSO" && <button type="button" className="cyber-btn cyber-btn-gold px-2.5 py-1 text-[0.7rem]" onClick={() => handleApprovalAction(p.id, "SUSPENSO")}>SUSPENDER</button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {tab === "sub" && <AdminSubscriptions adminIds={adminIds} refreshKey={refreshKey} />}
        {tab === "cfg" && <AdminSettings onSignedOut={() => setAdmin(null)} />}
      </main>
    </div>
  );
}