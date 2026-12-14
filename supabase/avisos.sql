-- Avisos al móvil (notificaciones web) cuando baja el precio de un deseo.
create table if not exists public.wl_push (
  endpoint text primary key,
  espacio uuid not null references public.wl_espacios(id) on delete cascade,
  quien text not null check (quien in ('a','b')),
  sub jsonb not null,
  creado timestamptz not null default now()
);
create table if not exists public.wl_avisos (
  id bigserial primary key,
  espacio uuid not null references public.wl_espacios(id) on delete cascade,
  quien text check (quien in ('a','b')),           -- null = a los dos
  item uuid,
  titulo text not null,
  texto text not null,
  enviado boolean not null default false,
  creado timestamptz not null default now()
);
alter table public.wl_push enable row level security;
alter table public.wl_avisos enable row level security;
revoke all on public.wl_push, public.wl_avisos from anon, authenticated;

create or replace function public.wl_push_alta(p_codigo text, p_quien text, p_sub jsonb) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare e uuid := wl__espacio(p_codigo); ep text := p_sub->>'endpoint';
begin
  if e is null then raise exception 'no existe'; end if;
  if p_quien not in ('a','b') or ep is null or ep !~ '^https://' or length(p_sub::text) > 4000 then raise exception 'datos no válidos'; end if;
  if (select count(*) from wl_push where espacio = e) >= 20 then raise exception 'demasiados dispositivos'; end if;
  insert into wl_push(endpoint, espacio, quien, sub) values (ep, e, p_quien, p_sub)
  on conflict (endpoint) do update set espacio = excluded.espacio, quien = excluded.quien, sub = excluded.sub;
  return true;
end $$;

create or replace function public.wl_push_baja(p_codigo text, p_endpoint text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare e uuid := wl__espacio(p_codigo);
begin
  if e is null then raise exception 'no existe'; end if;
  delete from wl_push where endpoint = p_endpoint and espacio = e;
  return true;
end $$;

create or replace function public.wl_push_prueba(p_codigo text, p_quien text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare e uuid := wl__espacio(p_codigo);
begin
  if e is null then raise exception 'no existe'; end if;
  if (select count(*) from wl_avisos where espacio = e and creado > now() - interval '10 minutes') > 10 then raise exception 'Espera un poco'; end if;
  insert into wl_avisos(espacio, quien, titulo, texto) values (e, p_quien, 'Deseos', 'Los avisos funcionan en este dispositivo');
  return true;
end $$;

-- Robot: avisos pendientes con sus dispositivos
create or replace function public.wl_robot_avisos(p_clave text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not wl__robot_ok(p_clave) then raise exception 'no'; end if;
  delete from wl_avisos where enviado and creado < now() - interval '30 days';
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'titulo', a.titulo, 'texto', a.texto, 'item', a.item,
      'subs', coalesce((select jsonb_agg(p.sub) from wl_push p where p.espacio = a.espacio and (a.quien is null or p.quien = a.quien)), '[]'::jsonb)))
    from wl_avisos a where not a.enviado), '[]'::jsonb);
end $$;

create or replace function public.wl_robot_avisado(p_clave text, p_id bigint, p_caducados text[] default '{}') returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not wl__robot_ok(p_clave) then raise exception 'no'; end if;
  update wl_avisos set enviado = true where id = p_id;
  delete from wl_push where endpoint = any(coalesce(p_caducados, '{}'));
  return true;
end $$;

grant execute on function public.wl_push_alta(text, text, jsonb), public.wl_push_baja(text, text), public.wl_push_prueba(text, text),
  public.wl_robot_avisos(text), public.wl_robot_avisado(text, bigint, text[]) to anon, authenticated;
