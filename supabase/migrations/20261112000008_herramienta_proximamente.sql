-- Herramientas "Próximamente": pueden existir sin enlace y se muestran con otro color.
alter table public.tools add column coming_soon boolean not null default false;
alter table public.tools alter column url drop not null;
alter table public.tools drop constraint tools_url_check;
alter table public.tools add constraint tools_url_check check (
  (url is null and coming_soon)
  or (url is not null and url ~ '^https://[^[:space:]]+$' and length(url) <= 1000)
);
