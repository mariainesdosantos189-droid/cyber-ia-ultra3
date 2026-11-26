import { createFileRoute } from "@tanstack/react-router";
import { AdminPanel } from "@/components/admin/AdminPanel";

export const Route = createFileRoute("/admin/login")({
  ssr: false,
  pendingComponent: () => (
    <div className="cyber-bg-portal grid min-h-screen place-items-center text-sm text-muted-foreground">
      Carregando painel administrativo...
    </div>
  ),
  head: () => ({
    meta: [
      { title: "CYBER AI — Acesso administrativo" },
      { name: "description", content: "Login restrito ao painel administrativo da CYBER AI." },
      { property: "og:title", content: "CYBER AI — Acesso administrativo" },
      { property: "og:description", content: "Login restrito ao painel administrativo da CYBER AI." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: AdminPanel,
});