
create type public.app_role as enum ('admin', 'client');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create policy "own roles" on public.user_roles for select to authenticated using (user_id = auth.uid());

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null,
  approval_status text not null default 'PENDENTE' check (approval_status in ('PENDENTE','APROVADO','REJEITADO','SUSPENSO')),
  plan text check (plan in ('DIARIO','BASIC','INTERMEDIARIO','PRO_V3')),
  subscription_status text not null default 'INTERESSADO' check (subscription_status in ('INTERESSADO','AGUARDANDO_PAGAMENTO','ATIVO','VENCIDO','CANCELADO')),
  sub_start date,
  sub_due date,
  blocked boolean not null default false,
  blocked_at timestamptz,
  blocked_by uuid references public.profiles(id) on delete set null,
  block_reason text,
  created_at timestamptz not null default now()
);
grant select, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'NOVA' check (status in ('NOVA','PENDENTE','EM_ATENDIMENTO','RESPONDIDA')),
  assigned_admin_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.conversations to authenticated;
grant all on public.conversations to service_role;
alter table public.conversations enable row level security;

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid references public.profiles(id) on delete cascade,
  sender_type text not null check (sender_type in ('cliente','admin','ia')),
  content text not null check (char_length(content) between 1 and 8000),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint messages_sender_required check (sender_type = 'ia' or sender_id is not null)
);
grant select, insert on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;
grant all on public.messages to service_role;
alter table public.messages enable row level security;

create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('PENDENTE','APROVADO','REJEITADO','SUSPENSO')),
  approved_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
grant select on public.approvals to authenticated;
grant all on public.approvals to service_role;
alter table public.approvals enable row level security;

create table public.admin_logins (
  username text primary key check (username = lower(username)),
  user_id uuid not null unique references public.profiles(id) on delete cascade
);
grant all on public.admin_logins to service_role;
alter table public.admin_logins enable row level security;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan text not null,
  amount numeric(10,2),
  period_start date,
  period_due date not null,
  note text,
  confirmed_by uuid references public.profiles(id) on delete set null,
  confirmed_at timestamptz not null default now()
);
grant select on public.payments to authenticated;
grant all on public.payments to service_role;
alter table public.payments enable row level security;

create table public.activity_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  detail text,
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
grant select on public.activity_log to authenticated;
grant all on public.activity_log to service_role;
alter table public.activity_log enable row level security;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('PROXIMO_VENCIMENTO','VENCIDA','BLOQUEADO','PAGAMENTO_AGUARDANDO','RENOVACAO','CADASTRO')),
  user_id uuid references public.profiles(id) on delete cascade,
  message text not null,
  ref text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant all on public.notifications to service_role;
alter table public.notifications enable row level security;

create table public.app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
grant select, update on public.app_settings to authenticated;
grant all on public.app_settings to service_role;
alter table public.app_settings enable row level security;
insert into public.app_settings (key, value) values
  ('ai_mode','manual'),
  ('model_basic','anthropic/claude-haiku-4-5'),
  ('model_advanced','anthropic/claude-sonnet-5'),
  ('model_pro','anthropic/claude-opus-5-5'),
  ('ai_limit_hour','30');

create index idx_conv_user on public.conversations(user_id, updated_at desc);
create index idx_msg_conv on public.messages(conversation_id, created_at);
create index idx_prof_status on public.profiles(approval_status, created_at desc);
create index idx_pay_user on public.payments(user_id, confirmed_at desc);
create index idx_act_user on public.activity_log(user_id, created_at desc);

create or replace function public.hoje_belem() returns date language sql stable set search_path = public as
$$ select (now() at time zone 'America/Belem')::date $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(), 'admin')
$$;

create or replace function public.can_chat() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p
    where p.id = auth.uid() and not public.has_role(p.id,'admin') and p.approval_status = 'APROVADO'
      and not p.blocked and p.subscription_status = 'ATIVO'
      and p.sub_due is not null and p.sub_due >= public.hoje_belem());
$$;

create or replace function public.my_access() returns text
language sql stable security definer set search_path = public as $$
  select case
    when public.has_role(p.id,'admin') then 'NAO_CLIENTE'
    when p.approval_status <> 'APROVADO' then p.approval_status
    when p.blocked then 'BLOQUEADO'
    when p.subscription_status = 'VENCIDO'
      or (p.subscription_status = 'ATIVO' and (p.sub_due is null or p.sub_due < public.hoje_belem())) then 'VENCIDO'
    when p.subscription_status <> 'ATIVO' then 'SEM_ASSINATURA'
    else 'OK' end
  from public.profiles p where p.id = auth.uid();
$$;

-- policies
create policy prof_select on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy prof_update on public.profiles for update to authenticated using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());
create policy conv_select on public.conversations for select to authenticated using (public.is_admin() or (user_id = auth.uid() and public.can_chat()));
create policy conv_insert on public.conversations for insert to authenticated with check (user_id = auth.uid() and public.can_chat());
create policy conv_update on public.conversations for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy msg_select on public.messages for select to authenticated using (public.is_admin() or (public.can_chat() and exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = auth.uid())));
create policy msg_insert_client on public.messages for insert to authenticated with check (sender_type = 'cliente' and sender_id = auth.uid() and public.can_chat() and exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = auth.uid()));
create policy msg_insert_admin on public.messages for insert to authenticated with check (sender_type = 'admin' and sender_id = auth.uid() and public.is_admin());
create policy msg_update_read on public.messages for update to authenticated using (public.is_admin() or (public.can_chat() and exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = auth.uid()))) with check (true);
create policy appr_select on public.approvals for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy pay_admin on public.payments for select to authenticated using (public.is_admin());
create policy act_admin on public.activity_log for select to authenticated using (public.is_admin());
create policy ntf_select on public.notifications for select to authenticated using (public.is_admin());
create policy ntf_update on public.notifications for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy set_select on public.app_settings for select to authenticated using (public.is_admin());
create policy set_update on public.app_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- triggers
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, email)
  values (new.id, left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'),''), split_part(new.email,'@',1)),120), new.email);
  insert into public.user_roles (user_id, role) values (new.id, 'client');
  insert into public.approvals (user_id, status) values (new.id, 'PENDENTE');
  insert into public.activity_log (user_id, kind, detail) values (new.id, 'CADASTRO', 'Cadastro recebido');
  insert into public.notifications (kind, user_id, message) values ('CADASTRO', new.id, 'Novo cadastro pendente: ' || new.email);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.approval_status is distinct from old.approval_status or new.plan is distinct from old.plan
       or new.subscription_status is distinct from old.subscription_status
       or new.sub_start is distinct from old.sub_start or new.sub_due is distinct from old.sub_due
       or new.blocked is distinct from old.blocked or new.blocked_at is distinct from old.blocked_at
       or new.blocked_by is distinct from old.blocked_by or new.block_reason is distinct from old.block_reason
       or new.email is distinct from old.email or new.id is distinct from old.id then
      raise exception 'Alteração não permitida';
    end if;
  end if;
  return new;
end $$;
create trigger trg_guard_profile before update on public.profiles for each row execute function public.guard_profile_update();

create or replace function public.log_approval() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.approval_status is distinct from old.approval_status then
    insert into public.approvals (user_id, status, approved_by) values (new.id, new.approval_status, auth.uid());
    insert into public.activity_log (user_id, kind, detail, actor_id)
    values (new.id, case new.approval_status when 'APROVADO' then 'APROVACAO' when 'REJEITADO' then 'REJEICAO'
            when 'SUSPENSO' then 'SUSPENSAO' else 'STATUS' end, 'Cadastro: ' || new.approval_status, auth.uid());
  end if;
  return new;
end $$;
create trigger trg_log_approval after update on public.profiles for each row execute function public.log_approval();

create or replace function public.on_message_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.sender_type = 'cliente' then
    update public.conversations set status = 'PENDENTE', updated_at = now() where id = new.conversation_id;
  else
    update public.conversations set status = 'RESPONDIDA', assigned_admin_id = coalesce(new.sender_id, assigned_admin_id), updated_at = now()
    where id = new.conversation_id;
  end if;
  return new;
end $$;
create trigger trg_msg_insert after insert on public.messages for each row execute function public.on_message_insert();

-- admin RPCs
create or replace function public.admin_block(p_user uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text; v_reason text := nullif(left(trim(coalesce(p_reason,'')), 300), '');
begin
  if not public.is_admin() then raise exception 'Somente administrador'; end if;
  update public.profiles set blocked = true, blocked_at = now(), blocked_by = auth.uid(), block_reason = v_reason
   where id = p_user and not public.has_role(id,'admin') returning name into v_name;
  if not found then raise exception 'Cliente não encontrado'; end if;
  insert into public.activity_log (user_id, kind, detail, actor_id) values (p_user, 'BLOQUEIO', coalesce(v_reason, 'sem motivo informado'), auth.uid());
  insert into public.notifications (kind, user_id, message) values ('BLOQUEADO', p_user, 'Cliente bloqueado: ' || v_name);
end $$;

create or replace function public.admin_unblock(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.profiles;
begin
  if not public.is_admin() then raise exception 'Somente administrador'; end if;
  select * into r from public.profiles where id = p_user and not public.has_role(id,'admin');
  if not found then raise exception 'Cliente não encontrado'; end if;
  if not r.blocked then raise exception 'O cliente não está bloqueado'; end if;
  if r.subscription_status <> 'ATIVO' or r.sub_due is null or r.sub_due < public.hoje_belem()
     or not exists (select 1 from public.payments where user_id = p_user and period_due >= public.hoje_belem()) then
    raise exception 'Desbloqueio exige assinatura ativa com pagamento já confirmado manualmente. Use RENOVAR ASSINATURA.';
  end if;
  update public.profiles set blocked = false, blocked_at = null, blocked_by = null, block_reason = null where id = p_user;
  insert into public.activity_log (user_id, kind, detail, actor_id) values (p_user, 'DESBLOQUEIO', 'Bloqueio removido', auth.uid());
end $$;

create or replace function public.admin_renew(p_user uuid, p_plan text, p_due date, p_amount numeric default null,
                                              p_note text default null, p_unblock boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare r public.profiles; v_today date := public.hoje_belem();
begin
  if not public.is_admin() then raise exception 'Somente administrador'; end if;
  if p_plan not in ('DIARIO','BASIC','INTERMEDIARIO','PRO_V3') then raise exception 'Plano inválido'; end if;
  if p_due is null or p_due < v_today then raise exception 'Informe um vencimento a partir de hoje'; end if;
  if p_amount is not null and p_amount < 0 then raise exception 'Valor inválido'; end if;
  select * into r from public.profiles where id = p_user and not public.has_role(id,'admin') and approval_status = 'APROVADO';
  if not found then raise exception 'Cliente não encontrado ou cadastro não aprovado'; end if;
  update public.profiles set plan = p_plan, subscription_status = 'ATIVO', sub_start = v_today, sub_due = p_due where id = p_user;
  insert into public.payments (user_id, plan, amount, period_start, period_due, note, confirmed_by)
    values (p_user, p_plan, p_amount, v_today, p_due, left(p_note, 200), auth.uid());
  insert into public.activity_log (user_id, kind, detail, actor_id)
    values (p_user, 'PAGAMENTO', 'Pagamento confirmado manualmente. Plano ' || p_plan, auth.uid()),
           (p_user, 'RENOVACAO', 'Vencimento em ' || to_char(p_due, 'DD/MM/YYYY'), auth.uid());
  insert into public.notifications (kind, user_id, message)
    values ('RENOVACAO', p_user, 'Renovação concluída: ' || r.name || ' até ' || to_char(p_due, 'DD/MM/YYYY'));
  if p_unblock and r.blocked then
    update public.profiles set blocked = false, blocked_at = null, blocked_by = null, block_reason = null where id = p_user;
    insert into public.activity_log (user_id, kind, detail, actor_id) values (p_user, 'DESBLOQUEIO', 'Bloqueio removido junto com a confirmação do pagamento', auth.uid());
  elsif r.blocked then
    return 'BLOQUEIO_ADMINISTRATIVO_ATIVO';
  end if;
  return 'OK';
end $$;

create or replace function public.admin_set_subscription(p_user uuid, p_plan text, p_status text, p_start date, p_due date) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if not public.is_admin() then raise exception 'Somente administrador'; end if;
  if p_plan is not null and p_plan not in ('DIARIO','BASIC','INTERMEDIARIO','PRO_V3') then raise exception 'Plano inválido'; end if;
  if p_status is not null and p_status not in ('AGUARDANDO_PAGAMENTO','VENCIDO','CANCELADO') then
    raise exception 'Para ativar, use RENOVAR ASSINATURA (exige confirmação do pagamento)'; end if;
  update public.profiles set plan = coalesce(p_plan, plan), subscription_status = coalesce(p_status, subscription_status),
         sub_start = coalesce(p_start, sub_start), sub_due = coalesce(p_due, sub_due)
   where id = p_user and not public.has_role(id,'admin') returning name into v_name;
  if not found then raise exception 'Cliente não encontrado'; end if;
  insert into public.activity_log (user_id, kind, detail, actor_id)
    values (p_user, 'CONFIGURACAO', concat_ws(' · ', 'Plano ' || p_plan, 'Status ' || p_status,
            'Início ' || to_char(p_start, 'DD/MM/YYYY'), 'Vencimento ' || to_char(p_due, 'DD/MM/YYYY')), auth.uid());
  if p_status = 'AGUARDANDO_PAGAMENTO' then
    insert into public.notifications (kind, user_id, message) values ('PAGAMENTO_AGUARDANDO', p_user, 'Pagamento aguardando confirmação: ' || v_name);
  end if;
end $$;

create or replace function public.expire_subscriptions() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer; v_today date := public.hoje_belem();
begin
  with v as (
    update public.profiles set subscription_status = 'VENCIDO'
     where subscription_status = 'ATIVO' and sub_due is not null and sub_due < v_today
     returning id, name),
  l as (insert into public.activity_log (user_id, kind, detail) select id, 'VENCIMENTO', 'Assinatura vencida' from v)
  insert into public.notifications (kind, user_id, message) select 'VENCIDA', id, 'Assinatura vencida: ' || name from v;
  get diagnostics n = row_count;
  insert into public.notifications (kind, user_id, message, ref)
  select 'PROXIMO_VENCIMENTO', p.id, 'Vence em ' || to_char(p.sub_due, 'DD/MM/YYYY') || ': ' || p.name, p.sub_due::text
    from public.profiles p
   where p.subscription_status = 'ATIVO' and not p.blocked and p.sub_due between v_today and v_today + 3
     and not exists (select 1 from public.notifications x where x.user_id = p.id and x.kind = 'PROXIMO_VENCIMENTO' and x.ref = p.sub_due::text);
  return n;
end $$;

create or replace function public.admin_check_expiry() returns integer
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Somente administrador'; end if;
  return public.expire_subscriptions();
end $$;

revoke execute on function public.expire_subscriptions() from public, anon, authenticated;
revoke execute on function public.admin_block(uuid, text) from public, anon;
revoke execute on function public.admin_unblock(uuid) from public, anon;
revoke execute on function public.admin_renew(uuid, text, date, numeric, text, boolean) from public, anon;
revoke execute on function public.admin_set_subscription(uuid, text, text, date, date) from public, anon;
revoke execute on function public.admin_check_expiry() from public, anon;
revoke execute on function public.my_access() from public, anon;
grant execute on function public.admin_block(uuid, text), public.admin_unblock(uuid),
  public.admin_renew(uuid, text, date, numeric, text, boolean),
  public.admin_set_subscription(uuid, text, text, date, date), public.admin_check_expiry(),
  public.my_access() to authenticated;

alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.conversations;
alter publication supabase_realtime add table public.profiles;
alter publication supabase_realtime add table public.notifications;
