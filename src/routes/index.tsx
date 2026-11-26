import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type PointerEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CyberBrainCanvas } from "@/components/CyberBrainCanvas";
import { COMMERCIAL_PLANS, MODULES_DATA, WHATSAPP_URL, type CommercialPlan } from "@/lib/cyber";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CYBER AI — Inteligência artificial para a nova era da cibersegurança" },
      {
        name: "description",
        content:
          "Plataforma de IA para cibersegurança defensiva, engenharia social ética, análise de golpes e OSINT responsável.",
      },
      {
        property: "og:title",
        content: "CYBER AI — Inteligência artificial para a nova era da cibersegurança",
      },
      {
        property: "og:description",
        content:
          "Plataforma de IA para cibersegurança defensiva, engenharia social ética, análise de golpes e OSINT responsável.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: IndexPage,
});

function PlanCard({
  plan,
  onSelect,
}: {
  plan: CommercialPlan;
  onSelect: (p: CommercialPlan) => void;
}) {
  const [tilt, setTilt] = useState("");

  const handleMove = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    setTilt(`rotateY(${x * 14}deg) rotateX(${-y * 14}deg)`);
  };

  const btnClass =
    plan.buttonVariant === "primary"
      ? "cyber-btn cyber-btn-primary w-full"
      : plan.buttonVariant === "gold"
        ? "cyber-btn cyber-btn-gold w-full"
        : "cyber-btn w-full";

  return (
    <article
      className={plan.isPro ? "cyber-plan cyber-plan-pro flex flex-col" : "cyber-plan flex flex-col"}
      style={tilt ? { transform: tilt } : undefined}
      onPointerMove={handleMove}
      onPointerLeave={() => setTilt("")}
    >
      {plan.seal && (
        <span className={plan.sealVariant === "violet" ? "cyber-seal cyber-seal-violet" : "cyber-seal"}>
          {plan.seal}
        </span>
      )}
      <h3 className={plan.isPro ? "text-base font-bold tracking-[0.18em] text-cyber-gold" : "text-base font-bold tracking-[0.18em]"}>
        {plan.title}
      </h3>
      <div className="my-3 text-4xl font-black tracking-tight">
        {plan.price}{" "}
        <small className="text-sm font-normal text-muted-foreground">{plan.unit}</small>
      </div>
      <ul className="mb-6 flex-1 space-y-0 text-sm text-foreground/80">
        {plan.features.map((feat) => (
          <li key={feat} className="border-b border-border py-1.5 before:mr-1.5 before:text-[0.7rem] before:text-cyber-blue before:content-['◆']">
            {feat}
          </li>
        ))}
      </ul>
      <button type="button" className={btnClass} onClick={() => onSelect(plan)}>
        {plan.buttonLabel}
      </button>
    </article>
  );
}

function IndexPage() {
  const [selectedPlan, setSelectedPlan] = useState<CommercialPlan | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!selectedPlan) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedPlan(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedPlan]);

  const openPlan = (plan: CommercialPlan) => {
    setSelectedPlan(plan);
    setCopied(false);
  };

  const copyMessage = async () => {
    if (!selectedPlan) return;
    try {
      await navigator.clipboard.writeText(selectedPlan.whatsappText);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-background/80 px-[5vw] py-3.5 backdrop-blur-md">
        <a href="#inicio" className="flex items-center gap-2.5 font-display font-extrabold tracking-[0.2em]" aria-label="CYBER AI">
          <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" className="h-7 w-7 text-cyber-gold" aria-hidden="true">
            <path d="M3 24 6 10l6 7 4-11 4 11 6-7 3 14z" />
            <path d="M5 28h22" className="text-cyber-blue" stroke="currentColor" />
          </svg>
          CYBER AI
        </a>
        <nav aria-label="Principal" className="hidden items-center gap-6 text-sm text-muted-foreground xl:flex">
          <a href="#inicio" className="transition-colors hover:text-cyber-blue">Início</a>
          <a href="#ferramentas" className="transition-colors hover:text-cyber-blue">Ferramentas</a>
          <a href="#planos" className="transition-colors hover:text-cyber-blue">Planos</a>
          <a href="#sobre" className="transition-colors hover:text-cyber-blue">Sobre</a>
          <a href="#suporte" className="transition-colors hover:text-cyber-blue">Suporte</a>
        </nav>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <Link to="/cliente" className="cyber-btn cyber-btn-active flex-1 px-3 py-2 text-xs sm:flex-none">
            ÁREA DO CLIENTE
          </Link>
          <Button asChild variant="outline" size="sm" className="h-auto flex-1 border-cyber-gold py-2 text-xs text-cyber-gold sm:flex-none">
            <Link to="/admin/login">
              <ShieldCheck aria-hidden="true" />
              Painel administrativo
            </Link>
          </Button>
        </div>
      </header>

      <main>
        <div id="inicio" className="relative grid min-h-[86vh] items-center overflow-hidden px-[5vw] py-14">
          <CyberBrainCanvas />
          <div className="relative z-10 max-w-[640px]">
            <div className="text-xs font-semibold tracking-[0.3em] text-cyber-gold">
              PLATAFORMA DE IA · CIBERSEGURANÇA DEFENSIVA
            </div>
            <h1 className="cyber-chrome cyber-hero-title my-4">CYBER AI</h1>
            <p className="max-w-[30ch] text-lg font-bold leading-snug sm:text-2xl">
              SUA INTELIGÊNCIA ARTIFICIAL PARA A NOVA ERA DA CIBERSEGURANÇA.
            </p>
            <p className="mt-3 max-w-[48ch] text-base text-muted-foreground">
              Explore o poder da inteligência artificial aplicada à segurança digital, análise de ameaças e engenharia social ética.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/cliente" className="cyber-btn cyber-btn-primary">ACESSAR IA</Link>
              <a href="#planos" className="cyber-btn">CONHECER PLANOS</a>
              <a href="#planos" className="cyber-btn cyber-btn-gold">CONTRATAR AGORA</a>
            </div>
          </div>
        </div>

        <section id="ferramentas" className="px-[5vw] py-20">
          <h2 className="cyber-chrome text-3xl font-extrabold sm:text-5xl">Módulos</h2>
          <p className="mt-2 max-w-[48ch] text-muted-foreground">
            Sete frentes de trabalho, todas voltadas a defesa, conscientização e treinamento autorizado.
          </p>
          <div className="mt-8 grid grid-cols-1 gap-px overflow-hidden rounded-[18px] border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
            {MODULES_DATA.map((mod) => (
              <div key={mod.name} className="bg-background p-6 transition-colors hover:bg-card">
                <b className="mb-1.5 block text-xs tracking-[0.14em] text-cyber-blue">{mod.name}</b>
                <p className="text-sm text-muted-foreground">{mod.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="planos" className="px-[5vw] py-20">
          <h2 className="cyber-chrome text-3xl font-extrabold sm:text-5xl">Planos</h2>
          <p className="mt-2 max-w-[54ch] text-muted-foreground">
            A contratação é feita pelo WhatsApp. O plano só é liberado depois da confirmação do pagamento pelo administrador.
          </p>
          <div className="mt-10 grid grid-cols-1 gap-6 [perspective:1200px] sm:grid-cols-2 xl:grid-cols-4">
            {COMMERCIAL_PLANS.map((plan) => (
              <PlanCard key={plan.code} plan={plan} onSelect={openPlan} />
            ))}
          </div>
          <p className="mt-7 text-sm text-muted-foreground">
            Estados da assinatura: interessado → aguardando pagamento → pagamento confirmado → assinatura ativa (ou cancelada).
          </p>
        </section>

        <section id="sobre" className="px-[5vw] py-20">
          <h2 className="cyber-chrome text-3xl font-extrabold sm:text-5xl">Sobre</h2>
          <p className="mt-3 max-w-[56ch] text-muted-foreground">
            A CYBER AI trabalha com segurança defensiva, treinamento autorizado e simulações controladas. Não auxilia roubo de credenciais, invasões ou fraudes.
          </p>
        </section>
      </main>

      <footer id="suporte" className="border-t border-border px-[5vw] pb-24 pt-10 text-sm text-muted-foreground">
        <div>CYBER AI © 2026</div>
        <nav aria-label="Rodapé" className="mt-3 flex flex-wrap gap-4">
          <a href="#inicio" className="hover:text-cyber-blue">Início</a>
          <a href="#ferramentas" className="hover:text-cyber-blue">Ferramentas</a>
          <a href="#planos" className="hover:text-cyber-blue">Planos</a>
          <a href="#sobre" className="hover:text-cyber-blue">Sobre</a>
          <Link to="/cliente" className="hover:text-cyber-blue">Área do cliente</Link>
          <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="hover:text-cyber-blue">Suporte</a>
          <a href="#sobre" className="hover:text-cyber-blue">Termos de uso</a>
          <a href="#sobre" className="hover:text-cyber-blue">Privacidade</a>
        </nav>
      </footer>

      <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" aria-label="Falar pelo WhatsApp" className="cyber-wa">
        <svg viewBox="0 0 32 32" className="h-7 w-7 fill-current" aria-hidden="true">
          <path d="M16 3a13 13 0 0 0-11 19.8L3 29l6.4-2A13 13 0 1 0 16 3zm7 18.3c-.3.8-1.7 1.5-2.4 1.6-.6.1-1.4.1-2.3-.1-.5-.2-1.2-.4-2-.8-3.6-1.6-5.9-5.2-6.1-5.4-.2-.2-1.4-1.9-1.4-3.6s.9-2.5 1.2-2.9c.3-.3.7-.4.9-.4h.7c.2 0 .5-.1.8.6l1 2.5c.1.2.1.4 0 .6l-.4.6-.5.6c-.2.2-.4.4-.2.8.2.3 1 1.6 2.1 2.6 1.4 1.2 2.6 1.6 3 1.8.3.2.5.1.7-.1l1-1.2c.2-.3.5-.2.8-.1l2.4 1.2c.3.1.5.2.6.3.1.2.1.8-.2 1.6z" />
        </svg>
      </a>

      {selectedPlan && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="plan-modal-title"
          className="fixed inset-0 z-40 grid place-items-center bg-background/80 p-5 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedPlan(null);
          }}
        >
          <div className="cyber-card max-h-[90dvh] w-full max-w-[460px] overflow-auto border-cyber-gold p-6">
            <h4 id="plan-modal-title" className="text-base font-bold tracking-[0.14em] text-cyber-gold">
              CYBER AI {selectedPlan.displayName} · {selectedPlan.price} / {selectedPlan.unitUpper}
            </h4>
            <p className="mt-2 text-sm text-muted-foreground">
              O link curto do WhatsApp não aceita texto pré-preenchido. Copie a mensagem abaixo, abra o WhatsApp e cole na conversa.
            </p>
            <div className="my-4 select-all rounded-xl border border-border bg-cyber-input p-3.5 text-sm">
              {selectedPlan.whatsappText}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button type="button" className="cyber-btn flex-1" onClick={copyMessage}>
                {copied ? "COPIADO ✓" : "COPIAR MENSAGEM"}
              </button>
              <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="cyber-btn cyber-btn-primary flex-1">
                ABRIR WHATSAPP
              </a>
              <button type="button" className="cyber-btn" onClick={() => setSelectedPlan(null)}>
                FECHAR
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
