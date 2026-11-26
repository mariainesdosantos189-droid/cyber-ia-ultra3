import { createFileRoute, notFound, redirect } from "@tanstack/react-router";

const LEGACY_REDIRECTS: Record<string, "/" | "/cliente" | "/admin/login"> = {
  index: "/",
  "index.html": "/",
  "cliente.html": "/cliente",
  "admin.html": "/admin/login",
};

export const Route = createFileRoute("/$")({
  beforeLoad: ({ params }) => {
    const splat = (params._splat ?? "").replace(/^\/+|\/+$/g, "").toLowerCase();
    const target = LEGACY_REDIRECTS[splat];
    if (target) {
      throw redirect({ to: target });
    }
    throw notFound();
  },
  component: () => null,
});