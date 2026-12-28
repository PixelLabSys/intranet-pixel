-- Las subpaginas de un manual se leen dentro de el (no salen como tarjeta aparte).
alter table public.manuals add column parent_id uuid references public.manuals (id) on delete cascade;
