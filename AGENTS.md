<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Architecture rules

- Keep user roles exclusively in `public.user_roles` checked via `public.has_role()` / `public.is_admin()`; never derive admin access from client state or profile columns.
- Keep privileged operations (admin username login and AI auto-reply generation) inside TanStack Start server functions in `src/lib/cyber.functions.ts` with dynamic `supabaseAdmin` imports inside handlers.
- Keep client portal (`/cliente`) and admin panel (`/admin`, `/admin/login`) on `ssr: false` routes so browser-stored sessions hydrate cleanly without SSR redirect loops.
- Define the shared terminal palette in global CSS semantic tokens and reuse it across the homepage and portals so the visual theme stays consistent.
- Keep the shared animated mascot in `CyberRobot`, using a locally hosted CC0 GLB with cloned materials and browser-resolved theme colors; mount only on client-rendered routes so 3D does not affect server rendering.
