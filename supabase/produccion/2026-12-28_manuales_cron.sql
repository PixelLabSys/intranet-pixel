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

-- Cada hora, al minuto 7. La llave anon es publica; la clave privada sale de Vault.
select cron.schedule('manuales_sync', '7 * * * *', $cron$
  select net.http_post(
    url := 'https://zifpfkivgdqdzlyulzwf.supabase.co/functions/v1/sync_notion',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'manuales_cron')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000);
$cron$);
