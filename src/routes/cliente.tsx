import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import {
  CLIENT_CONV_STATUS_LABELS,
  CLIENT_HELLO_MSG,
  formatDateTimeBR,
  getClientAccessError,
  translateAuthError,
} from "@/lib/cyber";
import { CyberRobot } from "@/components/CyberRobot";
import { triggerAiReplyFn } from "@/lib/cyber.functions";

export const Route = createFileRoute("/cliente")({
  ssr: false,
  pendingComponent: () => (
    <div className="cyber-bg-portal grid min-h-screen place-items-center text-sm text-muted-foreground">
      Carregando área do cliente...
    </div>
  ),
  head: () => ({
    meta: [
      { title: "CYBER AI — Área do cliente" },
      { name: "description", content: "Área exclusiva para clientes da plataforma CYBER AI." },
      { property: "og:title", content: "CYBER AI — Área do cliente" },
      { property: "og:description", content: "Área exclusiva para clientes da plataforma CYBER AI." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ClientePage,
});

type ClientView = "loading" | "cad" | "login" | "recovery" | "chat";
type ConversationRow = Tables<"conversations"> & {
  messages?: { sender_type: string; read_at: string | null }[];
};

function ClientePage() {
  const [view, setView] = useState<ClientView>("loading");
  const [me, setMe] = useState<Tables<"profiles"> | null>(null);
  const [cadName, setCadName] = useState("");
  const [cadEmail, setCadEmail] = useState("");
  const [cadPass, setCadPass] = useState("");
  const [cadPass2, setCadPass2] = useState("");
  const [cadDone, setCadDone] = useState(false);
  const [cadMsg, setCadMsg] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loginMsg, setLoginMsg] = useState("");
  const [newPass, setNewPass] = useState("");
  const [busy, setBusy] = useState(false);

  const [convs, setConvs] = useState<ConversationRow[]>([]);
  const [activeConv, setActiveConv] = useState<Tables<"conversations"> | null>(null);
  const [msgs, setMsgs] = useState<Tables<"messages">[]>([]);
  const [draft, setDraft] = useState("");
  const [chatErr, setChatErr] = useState("");
  const msgsEndRef = useRef<HTMLDivElement | null>(null);
  const activeConvRef = useRef<string | null>(null);
  const triggerAiReply = useServerFn(triggerAiReplyFn);

  activeConvRef.current = activeConv?.id ?? null;

  const loadConvs = useCallback(async () => {
    const { data } = await supabase
      .from("conversations")
      .select("*, messages(sender_type, read_at)")
      .order("updated_at", { ascending: false });
    setConvs((data as ConversationRow[] | null) ?? []);
  }, []);

  const loadMsgs = useCallback(async (convId: string | null) => {
    if (!convId) {
      setMsgs([]);
      return;
    }
    const { data } = await supabase
      .from("messages")
      .select("*")
      .eq("conversation_id", convId)
      .order("created_at", { ascending: true });
    setMsgs(data ?? []);
    await supabase
      .from("messages")
      .update({ read_at: new Date().toISOString() })
      .eq("conversation_id", convId)
      .neq("sender_type", "cliente")
      .is("read_at", null);
  }, []);

  const enterClient = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setView("login");
        return;
      }
      const [{ data: profile }, { data: accessCode }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase.rpc("my_access"),
      ]);
      const errMsg = !profile ? "Esta área é exclusiva para clientes." : getClientAccessError(accessCode);
      if (errMsg) {
        await supabase.auth.signOut().catch(() => {});
        setMe(null);
        setLoginMsg(errMsg);
        setView("login");
        return;
      }
      setMe(profile);
      setView("chat");
      await loadConvs();
    } catch {
      setMe(null);
      setLoginMsg("Não foi possível verificar sua sessão. Tente entrar novamente.");
      setView("login");
    }
  }, [loadConvs]);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((ev) => {
      if (ev === "PASSWORD_RECOVERY") setView("recovery");
    });
    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (data.session) void enterClient();
        else setView("cad");
      })
      .catch(() => {
        setView("cad");
      });
    return () => subscription.unsubscribe();
  }, [enterClient]);

  useEffect(() => {
    if (!me) return;
    const channel = supabase
      .channel(`cli-${me.id}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, async () => {
        const currentId = activeConvRef.current;
        if (currentId) {
          const { data: c } = await supabase
            .from("conversations")
            .select("*")
            .eq("id", currentId)
            .maybeSingle();
          if (c) setActiveConv(c);
          await loadMsgs(currentId);
        }
        await loadConvs();
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversations" }, () => {
        void loadConvs();
      })
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${me.id}` },
        async () => {
          const { data: accessCode } = await supabase.rpc("my_access");
          if (accessCode !== "OK") {
            await supabase.auth.signOut();
            setMe(null);
            setLoginMsg("Seu acesso foi alterado pela administração.");
            setView("login");
          }
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [me, loadConvs, loadMsgs]);

  useEffect(() => {
    msgsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs]);

  const handleSignUp = async (e: FormEvent) => {
    e.preventDefault();
    setCadMsg("");
    if (cadPass.length < 8) return setCadMsg("A senha precisa ter pelo menos 8 caracteres.");
    if (cadPass !== cadPass2) return setCadMsg("As senhas não conferem.");
    setBusy(true);
    try {
      const { error } = await supabase.auth.signUp({
        email: cadEmail.trim(),
        password: cadPass,
        options: {
          data: { name: cadName.trim() },
          emailRedirectTo: `${window.location.origin}/cliente`,
        },
      });
      setBusy(false);
      if (error) return setCadMsg(translateAuthError(error.message));
      await supabase.auth.signOut().catch(() => {});
      setCadDone(true);
      setCadMsg(
        "Seu cadastro foi recebido! Confirme seu e-mail e aguarde a aprovação da administração da CYBER AI.",
      );
    } catch {
      setBusy(false);
      setCadMsg("Não foi possível enviar seu cadastro. Tente novamente.");
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginMsg("");
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPass,
      });
      setBusy(false);
      if (error) return setLoginMsg(translateAuthError(error.message));
      await enterClient();
    } catch {
      setBusy(false);
      setLoginMsg("Não foi possível entrar agora. Tente novamente.");
    }
  };

  const handleForgot = async () => {
    const email = loginEmail.trim();
    if (!email) return setLoginMsg("Digite seu e-mail no campo acima.");
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/cliente`,
    });
    setLoginMsg("Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.");
  };

  const handleRecoverySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (newPass.length < 8) {
      toast.error("A senha precisa ter pelo menos 8 caracteres.");
      return;
    }
    const { error } = await supabase.auth.updateUser({ password: newPass });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Senha alterada.");
    setNewPass("");
    await enterClient();
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!me) return;
    const content = draft.trim();
    if (!content) return;
    setChatErr("");
    setBusy(true);
    let currentConv = activeConv;
    if (!currentConv) {
      const { data, error } = await supabase
        .from("conversations")
        .insert({ user_id: me.id })
        .select()
        .single();
      if (error || !data) {
        setBusy(false);
        return setChatErr("Não foi possível enviar. Verifique sua assinatura.");
      }
      currentConv = data;
      setActiveConv(data);
    }
    const { data: inserted, error } = await supabase
      .from("messages")
      .insert({
        conversation_id: currentConv.id,
        sender_id: me.id,
        sender_type: "cliente",
        content,
      })
      .select("id")
      .single();
    setBusy(false);
    if (error || !inserted) return setChatErr("Não foi possível enviar.");
    setDraft("");
    const { data: refreshed } = await supabase
      .from("conversations")
      .select("*")
      .eq("id", currentConv.id)
      .maybeSingle();
    if (refreshed) setActiveConv(refreshed);
    await Promise.all([loadMsgs(currentConv.id), loadConvs()]);
    void triggerAiReply({ data: { conversationId: currentConv.id, messageId: inserted.id } }).then(
      async (res) => {
        if (res?.status === "replied" || res?.status === "limit") {
          await Promise.all([loadMsgs(currentConv.id), loadConvs()]);
        }
      },
    );
  };

  if (view === "loading") {
    return <div className="cyber-bg-portal grid min-h-screen place-items-center text-sm text-muted-foreground">Carregando...</div>;
  }

  if (view === "cad" || view === "login" || view === "recovery") {
    return (
      <main className="cyber-bg-portal min-h-screen px-4 py-[7vh]">
        <CyberRobot className="portal-auth-robot" />
        <div className="portal-auth-form mx-auto max-w-[420px] p-6">
          <div className="mb-1 flex items-center justify-between">
            <div className="cyber-brand text-2xl">CYBER AI</div>
            <Link to="/" className="text-xs text-cyber-blue hover:underline">Início</Link>
          </div>
          {view === "cad" && (
            <>
              <h2 className="mb-3 text-base font-bold tracking-[0.08em]">SOLICITAR ACESSO</h2>
              {!cadDone && (
                <form onSubmit={handleSignUp} className="space-y-3">
                  <div>
                    <label htmlFor="c-nome" className="mb-1 block text-xs text-muted-foreground">Nome completo</label>
                    <input id="c-nome" className="cyber-input" required maxLength={120} autoComplete="name" value={cadName} onChange={(e) => setCadName(e.target.value)} />
                  </div>
                  <div>
                    <label htmlFor="c-email" className="mb-1 block text-xs text-muted-foreground">E-mail</label>
                    <input id="c-email" type="email" className="cyber-input" required autoComplete="email" value={cadEmail} onChange={(e) => setCadEmail(e.target.value)} />
                  </div>
                  <div>
                    <label htmlFor="c-pass" className="mb-1 block text-xs text-muted-foreground">Senha (mínimo 8 caracteres)</label>
                    <input id="c-pass" type="password" className="cyber-input" required minLength={8} autoComplete="new-password" value={cadPass} onChange={(e) => setCadPass(e.target.value)} />
                  </div>
                  <div>
                    <label htmlFor="c-pass2" className="mb-1 block text-xs text-muted-foreground">Confirmar senha</label>
                    <input id="c-pass2" type="password" className="cyber-input" required autoComplete="new-password" value={cadPass2} onChange={(e) => setCadPass2(e.target.value)} />
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button type="submit" disabled={busy} className="cyber-btn cyber-btn-primary">SOLICITAR ACESSO</button>
                    <button type="button" className="text-sm text-cyber-blue hover:underline" onClick={() => setView("login")}>Já tenho conta</button>
                  </div>
                </form>
              )}
              {cadMsg && <p role="status" className="mt-3 text-sm text-cyber-gold">{cadMsg}</p>}
              {cadDone && (
                <button type="button" className="cyber-btn mt-4" onClick={() => setView("login")}>IR PARA ENTRAR</button>
              )}
            </>
          )}
          {view === "login" && (
            <>
              <h2 className="mb-3 text-base font-bold tracking-[0.08em]">ENTRAR</h2>
              <form onSubmit={handleLogin} className="space-y-3">
                <div>
                  <label htmlFor="l-email" className="mb-1 block text-xs text-muted-foreground">E-mail</label>
                  <input id="l-email" type="email" className="cyber-input" required autoComplete="email" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="l-pass" className="mb-1 block text-xs text-muted-foreground">Senha</label>
                  <input id="l-pass" type="password" className="cyber-input" required autoComplete="current-password" value={loginPass} onChange={(e) => setLoginPass(e.target.value)} />
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button type="submit" disabled={busy} className="cyber-btn cyber-btn-primary">ENTRAR</button>
                  <button type="button" className="text-sm text-cyber-blue hover:underline" onClick={handleForgot}>Esqueci minha senha</button>
                </div>
                <button type="button" className="block text-sm text-cyber-blue hover:underline" onClick={() => { setCadDone(false); setCadMsg(""); setView("cad"); }}>
                  Ainda não tenho conta
                </button>
              </form>
              {loginMsg && <p role="status" className="mt-3 text-sm text-cyber-gold">{loginMsg}</p>}
            </>
          )}
          {view === "recovery" && (
            <>
              <h2 className="mb-3 text-base font-bold tracking-[0.08em]">REDEFINIR SENHA</h2>
              <form onSubmit={handleRecoverySubmit} className="space-y-3">
                <div>
                  <label htmlFor="r-pass" className="mb-1 block text-xs text-muted-foreground">Nova senha (mínimo 8 caracteres)</label>
                  <input id="r-pass" type="password" className="cyber-input" required minLength={8} autoComplete="new-password" value={newPass} onChange={(e) => setNewPass(e.target.value)} />
                </div>
                <button type="submit" className="cyber-btn cyber-btn-primary">SALVAR NOVA SENHA</button>
              </form>
            </>
          )}
        </div>
      </main>
    );
  }

  return (
    <div className="cyber-bg-portal grid h-[100dvh] grid-cols-1 grid-rows-[auto_1fr] md:grid-cols-[280px_1fr] md:grid-rows-1">
      <aside className="max-h-[34vh] overflow-auto border-b border-border p-3 md:max-h-none md:border-b-0 md:border-r">
        <div className="cyber-brand text-xl">CYBER AI</div>
        <div className="text-xs text-muted-foreground">{me?.name}</div>
        <CyberRobot className="portal-sidebar-robot" />
        <div className="my-2.5 flex flex-wrap gap-2">
          <button type="button" className="cyber-btn cyber-btn-primary px-3 py-2 text-xs" onClick={() => { setActiveConv(null); setMsgs([]); }}>
            + NOVA CONVERSA
          </button>
          <button type="button" className="cyber-btn px-3 py-2 text-xs" onClick={async () => { await supabase.auth.signOut(); setMe(null); setView("login"); }}>
            SAIR
          </button>
        </div>
        <div className="space-y-1.5">
          {convs.map((c) => {
            const unread = (c.messages ?? []).filter((m) => m.sender_type !== "cliente" && !m.read_at).length;
            const isActive = activeConv?.id === c.id;
            return (
              <div
                key={c.id}
                role="button"
                tabIndex={0}
                className={isActive ? "cyber-list-item cyber-list-item-active text-xs" : "cyber-list-item text-xs"}
                onClick={() => { setActiveConv(c); void loadMsgs(c.id); }}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { setActiveConv(c); void loadMsgs(c.id); } }}
              >
                <span>{formatDateTimeBR(c.created_at)} · {CLIENT_CONV_STATUS_LABELS[c.status] ?? c.status}</span>
                {unread > 0 && (
                  <span className="ml-2 inline-block rounded-full bg-cyber-gold px-2 text-[0.72rem] font-extrabold text-primary-foreground">
                    {unread}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </aside>
      <section className="flex min-h-0 flex-col">
        <div role="status" className="border-b border-border px-4 py-2.5 text-xs text-muted-foreground">
          {activeConv ? `Atendimento: ${CLIENT_CONV_STATUS_LABELS[activeConv.status] ?? activeConv.status}` : "Nova conversa"}
        </div>
        <div aria-live="polite" className="flex min-h-[120px] flex-1 flex-col gap-2.5 overflow-auto p-4">
          {(!activeConv || msgs.length === 0) && <div className="cyber-bubble cyber-bubble-them">{CLIENT_HELLO_MSG}</div>}
          {msgs.map((m) => (
            <div key={m.id} title={formatDateTimeBR(m.created_at)} className={m.sender_type === "cliente" ? "cyber-bubble cyber-bubble-me" : "cyber-bubble cyber-bubble-them"}>
              {m.content}
            </div>
          ))}
          <div ref={msgsEndRef} />
        </div>
        <form onSubmit={handleSend} className="flex flex-wrap items-center gap-2 border-t border-border p-3">
          <textarea
            rows={2}
            maxLength={8000}
            placeholder="Escreva sua pergunta"
            aria-label="Mensagem"
            className="cyber-input flex-1"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button type="submit" disabled={busy} className="cyber-btn cyber-btn-primary">ENVIAR</button>
        </form>
        {chatErr && <p className="px-4 pb-2.5 text-sm text-cyber-gold">{chatErr}</p>}
      </section>
    </div>
  );
}