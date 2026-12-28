// Copia (solo lectura) los manuales de Notion a Supabase. La invoca un administrador (public.can_write()) o el cron de cada hora (x-cron-secret).
// Secretos: NOTION_TOKEN (integracion interna con permiso de leer contenido). NOTION_API_URL es opcional, para pruebas.
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.117.3";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const API = Deno.env.get("NOTION_API_URL") ?? "https://api.notion.com";
const BUDGET_MS = 100_000; // lo que no alcance queda para la siguiente corrida
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

class OutOfTime extends Error {}
type Block = Record<string, any>;
type Node = Record<string, unknown>;

let last = 0;
async function notion(path: string, deadline: number): Promise<any> {
  for (let attempt = 0; attempt < 4; attempt++) {
    if (Date.now() > deadline) throw new OutOfTime();
    const wait = last + 340 - Date.now(); // limite de Notion: unas 3 peticiones por segundo
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    const res = await fetch(API + path, {
      headers: { Authorization: `Bearer ${Deno.env.get("NOTION_TOKEN")}`, "Notion-Version": "2022-06-28" },
    });
    if (res.status === 429) {
      await res.body?.cancel();
      await new Promise((r) => setTimeout(r, Number(res.headers.get("retry-after") ?? 1) * 1000));
      continue;
    }
    if (!res.ok) { await res.body?.cancel(); throw new Error(`Notion respondió ${res.status}`); }
    return await res.json();
  }
  throw new Error("Notion está limitando las peticiones");
}

async function children(id: string, deadline: number): Promise<Block[]> {
  const out: Block[] = [];
  let cursor = "";
  do {
    const r = await notion(`/v1/blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`, deadline);
    out.push(...r.results);
    cursor = r.has_more ? r.next_cursor : "";
  } while (cursor);
  return out;
}

const clean = (id: string) => id.replaceAll("-", "").toLowerCase();
const https = (u: unknown) => (typeof u === "string" && u.startsWith("https://") ? u : undefined);

function rich(list: any[] = []): Node[] {
  return list.map((x) => {
    const a = x.annotations ?? {};
    const n: Node = { s: x.plain_text ?? "" };
    if (a.bold) n.b = 1;
    if (a.italic) n.i = 1;
    if (a.underline) n.u = 1;
    if (a.strikethrough) n.k = 1;
    if (a.code) n.c = 1;
    if (https(x.href)) n.href = x.href;
    return n;
  });
}

const TEXT: Record<string, string> = {
  paragraph: "p", heading_1: "h1", heading_2: "h2", heading_3: "h3", bulleted_list_item: "bul",
  numbered_list_item: "num", to_do: "todo", toggle: "toggle", quote: "quote", callout: "callout", code: "code",
};

// Las subpaginas se devuelven aparte (pages): no forman parte del texto del manual.
async function convert(blocks: Block[], ctx: { db: SupabaseClient; manual: string; deadline: number; pages: Block[] }, depth = 0): Promise<Node[]> {
  const out: Node[] = [];
  for (const b of blocks) {
    if (b.type === "child_page") { ctx.pages.push(b); continue; }
    const v = b[b.type] ?? {};
    const kids = async () => (b.has_children && depth < 4 ? await convert(await children(b.id, ctx.deadline), ctx, depth + 1) : []);
    if (TEXT[b.type]) {
      const n: Node = { t: TEXT[b.type], r: rich(v.rich_text) };
      if (b.type === "to_do") n.checked = !!v.checked;
      if (b.has_children) n.kids = await kids();
      out.push(n);
    } else if (b.type === "divider") out.push({ t: "divider" });
    else if (b.type === "image") out.push(await image(b, v, ctx));
    else if (b.type === "table") {
      const rows = (await children(b.id, ctx.deadline)).map((row) => (row.table_row?.cells ?? []).map(rich));
      out.push({ t: "table", header: !!v.has_column_header, rows });
    } else if (b.type === "column_list" || b.type === "column" || b.type === "synced_block") out.push(...await kids());
    else if (https(v.url)) out.push({ t: "link", url: v.url });
    else out.push({ t: "unsupported" });
  }
  return out;
}

async function image(b: Block, v: any, ctx: { db: SupabaseClient; manual: string; deadline: number }): Promise<Node> {
  const caption = rich(v.caption);
  if (v.type === "external") return https(v.external?.url) ? { t: "img", url: v.external.url, r: caption } : { t: "unsupported" };
  if (Date.now() > ctx.deadline) throw new OutOfTime();
  const res = await fetch(v.file.url);
  const type = (res.headers.get("content-type") ?? "").split(";")[0];
  if (!res.ok || !EXT[type]) { await res.body?.cancel(); return { t: "unsupported" }; }
  const path = `${ctx.manual}/${clean(b.id)}.${EXT[type]}`;
  const up = await ctx.db.storage.from("manuales").upload(path, await res.arrayBuffer(), { contentType: type, upsert: true });
  if (up.error) return { t: "unsupported" };
  return { t: "img", path, r: caption };
}

async function syncGroup(db: SupabaseClient, group: any, deadline: number): Promise<number> {
  const { data: known, error } = await db.from("manuals").select("id,notion_page_id,parent_id,edited_at,is_section").eq("group_id", group.id);
  if (error) throw error;
  const byPage = new Map((known ?? []).map((m) => [m.notion_page_id, m]));
  const seen: string[] = [];
  let updated = 0, position = 0;

  // parent: el manual que contiene la subpagina (null = tarjeta propia).
  const walk = async (pages: Block[], section: string | null, parent: string | null, depth: number) => {
    for (const p of pages) {
      const pid = clean(p.id);
      const title = String(p.child_page?.title ?? "").trim() || "Sin título";
      if (/^plantilla/i.test(title)) continue;
      const old = byPage.get(pid);
      seen.push(pid);
      const pos = position++;
      // Un manual con subpaginas se revisa siempre (editar una hija no cambia la fecha de la madre).
      const same = old && !old.is_section && !(known ?? []).some((m) => m.parent_id === old.id) && old.edited_at && Date.parse(old.edited_at) === Date.parse(p.last_edited_time);
      if (same) {
        const r = await db.from("manuals").update({ title, section, parent_id: parent, position: pos, removed: false }).eq("id", old.id);
        if (r.error) throw r.error;
        continue;
      }
      const id = old?.id ?? crypto.randomUUID();
      const ctx = { db, manual: id, deadline, pages: [] as Block[] };
      const content = await convert(await children(p.id, deadline), ctx);
      // Una pagina que solo contiene subpaginas es una subseccion, no un manual.
      const isSection = ctx.pages.length > 0 && content.every((n) => n.t === "divider" || (n.t === "p" && !(n.r as Node[]).some((x) => String(x.s).trim())));
      const r = await db.from("manuals").upsert({
        id, group_id: group.id, notion_page_id: pid, title, section, parent_id: parent, position: pos, removed: false,
        is_section: isSection, content: isSection ? [] : content,
        edited_at: isSection ? null : p.last_edited_time,
      }, { onConflict: "notion_page_id" });
      if (r.error) throw r.error;
      if (!isSection) updated++;
      if (ctx.pages.length && depth < 3) await walk(ctx.pages, isSection ? title : section, isSection ? parent : (parent ?? id), depth + 1);
    }
  };

  const top = { db, manual: group.id, deadline, pages: [] as Block[] };
  await convert(await children(group.notion_page_id, deadline), top);
  await walk(top.pages, null, null, 0);

  // Solo se ocultan cuando el grupo se recorrio completo (si algo fallo, ya se lanzo el error antes).
  const gone = (known ?? []).filter((m) => !seen.includes(m.notion_page_id)).map((m) => m.id);
  if (gone.length) {
    const r = await db.from("manuals").update({ removed: true }).in("id", gone);
    if (r.error) throw r.error;
  }
  return updated;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const secret = req.headers.get("x-cron-secret");
  if (secret) {
    const { data: ok } = await db.rpc("cron_secret_ok", { p_secret: secret });
    if (ok !== true) return json({ error: "No autorizado" }, 403);
  } else {
    const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: allowed, error: permErr } = await caller.rpc("can_write");
    if (permErr || allowed !== true) return json({ error: "No autorizado" }, 403);
  }
  if (!Deno.env.get("NOTION_TOKEN")) return json({ error: "Falta el secreto NOTION_TOKEN en Supabase" }, 500);

  // Dos sincronizaciones a la vez duplicarian trabajo: si hay una en curso, no se inicia otra.
  const { data: running } = await db.from("manual_sync").select("id").is("finished_at", null)
    .gt("started_at", new Date(Date.now() - 180_000).toISOString()).limit(1);
  if (running?.length) return json({ error: "Ya hay una sincronización en curso. Espera un par de minutos." }, 409);
  const { data: groups, error } = await db.from("manual_groups").select("*").eq("visible", true).order("position");
  if (error) return json({ error: "No se pudieron leer los grupos" }, 500);
  const { data: run } = await db.from("manual_sync").insert({}).select("id").single();

  const deadline = Date.now() + BUDGET_MS;
  const errors: string[] = [];
  let updated = 0, complete = true;
  for (const g of groups ?? []) {
    try { updated += await syncGroup(db, g, deadline); }
    catch (e) {
      complete = false;
      if (e instanceof OutOfTime) break;
      errors.push(`${g.name}: ${(e as Error).message ?? "error"}`);
    }
  }
  const result = { ok: errors.length === 0, complete, updated, errors };
  if (run) await db.from("manual_sync").update({ ...result, finished_at: new Date().toISOString() }).eq("id", run.id);
  return json(result);
});
