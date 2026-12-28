-- Sincronizacion automatica: la base genera la clave, la guarda en Vault y la funcion la verifica.
-- Nadie la copia ni la ve. El horario se programa en supabase/produccion (usa la URL del proyecto).
create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'manuales_cron')
where not exists (select 1 from vault.secrets where name = 'manuales_cron');

create function public.cron_secret_ok(p_secret text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'manuales_cron' and decrypted_secret = p_secret);
$$;
revoke execute on function public.cron_secret_ok(text) from public, anon, authenticated;
grant execute on function public.cron_secret_ok(text) to service_role;
