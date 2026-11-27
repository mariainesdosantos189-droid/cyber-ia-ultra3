import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUpRight, Check, Copy, ShieldCheck, Terminal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import terminalAsset from "@/assets/cyber-terminal.png.asset.json";
import { COMMERCIAL_PLANS, MODULES_DATA, WHATSAPP_URL, type CommercialPlan } from "@/lib/cyber";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CYBER AI — Inteligência artificial para cibersegurança" },
      { name: "description", content: "Inteligência artificial para segurança digital, análise de ameaças, OSINT responsável e treinamento autorizado. Conheça os planos da CYBER AI." },
      { property: "og:title", content: "CYBER AI — Inteligência artificial para cibersegurança" },
      { property: "og:description", content: "Segurança digital, análise de ameaças e engenharia social ética com a CYBER AI." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: IndexPage,
});

function PlanCard({ plan, onSelect }: { plan: CommercialPlan; onSelect: (plan: CommercialPlan) => void }) {
  return (
    <article className={`terminal-plan ${plan.isPro ? "terminal-plan-pro" : ""}`}>
      <div className="flex min-h-6 items-center justify-between gap-2">
        <h3 className="text-sm font-bold">{plan.title}</h3>
        {plan.seal && <span className="terminal-seal">{plan.seal}</span>}
      </div>
      <div className="my-6 font-sans text-4xl font-semibold">{plan.price}<small className="ml-2 text-sm font-normal text-muted-foreground">/ {plan.unit}</small></div>
      <ul className="mb-7 flex-1 space-y-3 font-sans text-sm text-muted-foreground">
        {plan.features.map((feature) => <li key={feature} className="flex items-start gap-2"><Check className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />{feature}</li>)}
      </ul>
      <Button variant={plan.isPro ? "default" : "outline"} className="terminal-button w-full" onClick={() => onSelect(plan)}>{plan.buttonLabel}<ArrowUpRight aria-hidden="true" /></Button>
    </article>
  );
}

function IndexPage() {
  const [selectedPlan, setSelectedPlan] = useState<CommercialPlan | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!selectedPlan) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setSelectedPlan(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedPlan]);
  const openPlan = (plan: CommercialPlan) => { setSelectedPlan(plan); setCopied(false); };
  const copyMessage = async () => {
    if (!selectedPlan) return;
    try { await navigator.clipboard.writeText(selectedPlan.whatsappText); setCopied(true); } catch { setCopied(false); }
  };

  return (
    <div className="terminal-home min-h-screen bg-background text-foreground">
      <header className="terminal-header">
        <a href="#inicio" className="terminal-logo" aria-label="CYBER AI"><Terminal className="size-6 text-primary" aria-hidden="true" />CYBER AI<span className="text-primary">_</span></a>
        <nav aria-label="Principal" className="hidden items-center gap-7 text-xs text-muted-foreground xl:flex">
          <a href="#ferramentas">Ferramentas</a><a href="#planos">Planos</a><a href="#sobre">Sobre</a><a href="#suporte">Suporte</a>
        </nav>
        <div className="terminal-access">
          <Button asChild variant="outline" className="terminal-button" size="sm"><Link to="/admin/login"><ShieldCheck aria-hidden="true" />Painel administrativo</Link></Button>
          <Button asChild className="terminal-button" size="sm"><Link to="/cliente">Área do cliente<ArrowUpRight aria-hidden="true" /></Link></Button>
        </div>
      </header>
      <main>
        <section id="inicio" className="terminal-hero">
          <img src={terminalAsset.url} alt="Rosto digital formado por linhas de código verde" className="terminal-hero-image" fetchPriority="high" />
          <div className="terminal-hero-content">
            <p className="terminal-eyebrow"><span className="terminal-status" />CIBERSEGURANÇA DEFENSIVA</p>
            <h1>CYBER AI<span className="terminal-cursor">_</span></h1>
            <p className="terminal-tagline">Inteligência artificial.<br />Segurança de verdade.</p>
            <p className="terminal-description">Análise de ameaças, segurança digital e engenharia social ética. Conhecimento para quem está do lado da defesa.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild className="terminal-button" size="lg"><Link to="/cliente">ACESSAR IA<ArrowUpRight aria-hidden="true" /></Link></Button>
              <Button asChild variant="outline" className="terminal-button" size="lg"><a href="#planos">CONHECER PLANOS<ArrowDown aria-hidden="true" /></a></Button>
            </div>
          </div>
          <div className="terminal-hero-foot"><span>CYBER AI / SEGURANÇA DIGITAL</span><a href="#ferramentas" aria-label="Ver módulos"><ArrowDown className="size-4" /></a><span>DEFESA · ANÁLISE · OSINT</span></div>
        </section>
        <section id="ferramentas" className="terminal-section">
          <div className="terminal-section-heading"><div><p className="terminal-eyebrow">01 / FERRAMENTAS</p><h2>Módulos de operação<span className="text-primary">.</span></h2></div><p>Sete frentes de trabalho. Um objetivo: proteger.</p></div>
          <div className="terminal-modules">
            {MODULES_DATA.map((mod, index) => <article key={mod.name} className="terminal-module"><span className="text-xs text-primary">[{String(index + 1).padStart(2, "0")}]</span><div><h3>{mod.name}</h3><p>{mod.desc}</p></div><ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" /></article>)}
          </div>
        </section>
        <section id="planos" className="terminal-section terminal-section-alt">
          <div className="terminal-section-heading"><div><p className="terminal-eyebrow">02 / ACESSO</p><h2>Escolha seu plano<span className="text-primary">.</span></h2></div><p>Contratação pelo WhatsApp. Liberação após confirmação do pagamento pelo administrador.</p></div>
          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">{COMMERCIAL_PLANS.map((plan) => <PlanCard key={plan.code} plan={plan} onSelect={openPlan} />)}</div>
        </section>
        <section id="sobre" className="terminal-section terminal-about">
          <div><p className="terminal-eyebrow">03 / SOBRE</p><h2>Do lado da defesa<span className="text-primary">.</span></h2></div>
          <p>A CYBER AI trabalha com segurança defensiva, treinamento autorizado e simulações controladas. Não auxilia roubo de credenciais, invasões ou fraudes.</p>
        </section>
      </main>
      <footer id="suporte" className="terminal-footer">
        <div className="flex flex-wrap items-center justify-between gap-5"><a href="#inicio" className="terminal-logo"><Terminal className="size-5 text-primary" aria-hidden="true" />CYBER AI</a><span className="text-xs text-muted-foreground">© 2026 CYBER AI</span></div>
        <nav aria-label="Rodapé" className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-xs text-muted-foreground"><a href="#ferramentas">Ferramentas</a><a href="#planos">Planos</a><a href="#sobre">Sobre</a><Link to="/cliente">Área do cliente</Link><a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">Suporte ↗</a><a href="#sobre">Termos de uso</a><a href="#sobre">Privacidade</a></nav>
      </footer>
      <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" aria-label="Falar pelo WhatsApp" className="cyber-wa"><svg viewBox="0 0 32 32" className="h-7 w-7 fill-current" aria-hidden="true"><path d="M16 3a13 13 0 0 0-11 19.8L3 29l6.4-2A13 13 0 1 0 16 3zm7 18.3c-.3.8-1.7 1.5-2.4 1.6-.6.1-1.4.1-2.3-.1-.5-.2-1.2-.4-2-.8-3.6-1.6-5.9-5.2-6.1-5.4-.2-.2-1.4-1.9-1.4-3.6s.9-2.5 1.2-2.9c.3-.3.7-.4.9-.4h.7c.2 0 .5-.1.8.6l1 2.5c.1.2.1.4 0 .6l-.4.6-.5.6c-.2.2-.4.4-.2.8.2.3 1 1.6 2.1 2.6 1.4 1.2 2.6 1.6 3 1.8.3.2.5.1.7-.1l1-1.2c.2-.3.5-.2.8-.1l2.4 1.2c.3.1.5.2.6.3.1.2.1.8-.2 1.6z" /></svg></a>
      {selectedPlan && <div role="dialog" aria-modal="true" aria-labelledby="plan-modal-title" className="fixed inset-0 z-40 grid place-items-center bg-background/90 p-5 backdrop-blur-sm" onClick={(event) => { if (event.target === event.currentTarget) setSelectedPlan(null); }}><div className="terminal-dialog">
        <div className="flex items-start justify-between gap-3"><h4 id="plan-modal-title" className="text-base font-bold text-primary">CYBER AI {selectedPlan.displayName} · {selectedPlan.price} / {selectedPlan.unitUpper}</h4><Button variant="ghost" size="icon" aria-label="Fechar" className="shrink-0" onClick={() => setSelectedPlan(null)}><X /></Button></div>
        <p className="mt-3 font-sans text-sm text-muted-foreground">Copie a mensagem abaixo, abra o WhatsApp e cole na conversa.</p><div className="my-5 select-all border border-border bg-secondary p-4 font-sans text-sm">{selectedPlan.whatsappText}</div>
        <div className="flex flex-col gap-2"><Button variant="outline" className="terminal-button" onClick={copyMessage}>{copied ? <Check /> : <Copy />}{copied ? "COPIADO" : "COPIAR MENSAGEM"}</Button><Button asChild className="terminal-button"><a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">ABRIR WHATSAPP<ArrowUpRight /></a></Button></div>
      </div></div>}
    </div>
  );
}
