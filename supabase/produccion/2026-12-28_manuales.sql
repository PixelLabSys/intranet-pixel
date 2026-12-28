-- Modulo Manuales: copia de solo lectura de paginas de Notion (ver docs/02-sdd/manuales.md).
create table public.manual_groups (
  id             uuid primary key default gen_random_uuid(),
  notion_page_id text not null unique check (notion_page_id ~ '^[0-9a-f]{32}$'),
  name           text not null check (length(name) between 1 and 60),
  position       int not null default 0,
  visible        boolean not null default true
);

create table public.manuals (
  id             uuid primary key default gen_random_uuid(),
  group_id       uuid not null references public.manual_groups (id) on delete cascade,
  notion_page_id text not null unique check (notion_page_id ~ '^[0-9a-f]{32}$'),
  section        text,
  is_section     boolean not null default false,
  title          text not null default '',
  position       int not null default 0,
  edited_at      timestamptz,
  content        jsonb not null default '[]'::jsonb,
  visible        boolean not null default true,
  removed        boolean not null default false,
  video_url      text check (video_url ~ '^https://drive\.google\.com/file/d/[A-Za-z0-9_-]+(/[^[:space:]]*)?$' and length(video_url) <= 500),
  video_version  int not null default 0,
  video_at       timestamptz
);

create table public.manual_sync (
  id          bigint generated always as identity primary key,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  ok          boolean,
  complete    boolean,
  updated     int not null default 0,
  errors      text[] not null default '{}'
);

-- Cada enlace de video nuevo sube la version y marca la fecha (para "Video por actualizar").
create function public.manual_video_stamp() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.video_url is distinct from old.video_url then
    if new.video_url is null then new.video_at := null;
    else new.video_version := old.video_version + 1; new.video_at := now(); end if;
  end if;
  return new;
end $$;
create trigger trg_manual_video before update on public.manuals for each row execute function public.manual_video_stamp();
create trigger trg_manual_groups_audit after insert or update or delete on public.manual_groups for each row execute function public.audit_row();

alter table public.manual_groups enable row level security;
alter table public.manuals       enable row level security;
alter table public.manual_sync   enable row level security;

create policy manual_groups_read on public.manual_groups for select to authenticated using ((visible and public.is_member()) or public.can_write());
create policy manual_groups_adm  on public.manual_groups for all    to authenticated using (public.can_write()) with check (public.can_write());
create policy manuals_read on public.manuals for select to authenticated using (
  public.can_write() or (visible and not removed and not is_section and public.is_member()
    and exists (select 1 from public.manual_groups g where g.id = group_id and g.visible)));
create policy manuals_upd  on public.manuals for update to authenticated using (public.can_write()) with check (public.can_write());
create policy manual_sync_adm on public.manual_sync for select to authenticated using (public.can_write());

revoke all on public.manual_groups, public.manuals, public.manual_sync from anon, authenticated;
grant select, insert, update, delete on public.manual_groups to authenticated;
grant select on public.manuals, public.manual_sync to authenticated;
grant update (visible, video_url) on public.manuals to authenticated;
grant select, insert, update, delete on public.manual_groups, public.manuals, public.manual_sync to service_role;

-- Imagenes de los manuales: bucket privado, solo miembros (URL firmada).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('manuales', 'manuales', false, 10485760, array['image/jpeg','image/png','image/webp','image/gif']);
create policy manuales_img_read on storage.objects for select to authenticated using (bucket_id = 'manuales' and public.is_member());
