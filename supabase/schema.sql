-- Deseos: lista de deseos para dos. Todo pasa por funciones con el código del espacio.
create table if not exists public.wl_espacios (
  id uuid primary key default gen_random_uuid(),
  codigo_hash text not null unique,
  ajustes jsonb not null default '{}'::jsonb,   -- nombres, emojis, colores
  creado timestamptz not null default now()
);
create table if not exists public.wl_items (
  id uuid primary key default gen_random_uuid(),
  espacio uuid not null references public.wl_espacios(id) on delete cascade,
  dueno text not null check (dueno in ('a','b')),
  url text,
  titulo text not null default '',
  imagen text,
  tienda text,
  precio numeric(12,2),
  moneda text default 'EUR',
  descripcion text default '',
  porque text default '',
  cuando text default 'algun-dia',
  fecha date,
  ganas int not null default 3 check (ganas between 1 and 5),
  categoria text default '',
  opciones text default '',
  precio_objetivo numeric(12,2),
  estado text not null default 'quiero' check (estado in ('quiero','conseguido','descartado')),
  reservado_por text check (reservado_por in ('a','b')),
  pendiente boolean not null default false,
  error text,
  revisado timestamptz,
  orden double precision,
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
alter table public.wl_items add column if not exists precio_manual boolean not null default false;
-- alternativas: otro modelo u otra tienda del mismo deseo
alter table public.wl_items add column if not exists padre uuid references public.wl_items(id) on delete cascade;
create index if not exists wl_items_padre on public.wl_items(padre);
create index if not exists wl_items_espacio on public.wl_items(espacio);
create table if not exists public.wl_precios (
  id bigserial primary key,
  item uuid not null references public.wl_items(id) on delete cascade,
  precio numeric(12,2) not null,
  fecha timestamptz not null default now()
);
create index if not exists wl_precios_item on public.wl_precios(item, fecha);
create table if not exists public.wl_robot (clave_hash text primary key);

alter table public.wl_espacios enable row level security;
alter table public.wl_items enable row level security;
alter table public.wl_precios enable row level security;
alter table public.wl_robot enable row level security;
revoke all on public.wl_espacios, public.wl_items, public.wl_precios, public.wl_robot from anon, authenticated;

create or replace function public.wl__espacio(p_codigo text) returns uuid
language sql stable security definer set search_path = public, extensions as $$
  select id from wl_espacios where codigo_hash = encode(digest(coalesce(p_codigo,''), 'sha256'), 'hex')
$$;
revoke all on function public.wl__espacio(text) from public, anon, authenticated;

-- Crear un espacio nuevo (devuelve nada; el código lo inventa el navegador, mínimo 16 caracteres)
create or replace function public.wl_crear(p_codigo text, p_ajustes jsonb) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if length(coalesce(p_codigo,'')) < 16 then raise exception 'codigo corto'; end if;
  if (select count(*) from wl_espacios where creado > now() - interval '1 hour') > 20 then raise exception 'demasiados'; end if;
  insert into wl_espacios(codigo_hash, ajustes) values (encode(digest(p_codigo,'sha256'),'hex'), coalesce(p_ajustes,'{}'));
  return true;
end $$;

create or replace function public.wl_ajustes(p_codigo text, p_ajustes jsonb default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare e uuid := wl__espacio(p_codigo); r jsonb;
begin
  if e is null then raise exception 'no existe'; end if;
  if p_ajustes is not null then update wl_espacios set ajustes = p_ajustes where id = e; end if;
  select ajustes into r from wl_espacios where id = e; return r;
end $$;

-- Lista completa; p_yo oculta quién ha reservado lo que es mío (sorpresa)
create or replace function public.wl_lista(p_codigo text, p_yo text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare e uuid := wl__espacio(p_codigo);
begin
  if e is null then raise exception 'no existe'; end if;
  return coalesce((select jsonb_agg(
    (to_jsonb(i) - 'espacio' - 'reservado_por') ||
    jsonb_build_object('reservado_por', case when i.dueno = p_yo then null else i.reservado_por end,
      'historial', coalesce((select jsonb_agg(jsonb_build_array(p.fecha, p.precio) order by p.fecha) from wl_precios p where p.item = i.id), '[]'::jsonb))
    order by i.creado desc) from wl_items i where i.espacio = e), '[]'::jsonb);
end $$;

create or replace function public.wl_guardar(p_codigo text, p_item jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare e uuid := wl__espacio(p_codigo); v_id uuid; v_url_antes text; v_precio_antes numeric; n numeric;
begin
  if e is null then raise exception 'no existe'; end if;
  if (select count(*) from wl_items where espacio = e) > 2000 then raise exception 'lleno'; end if;
  v_id := nullif(p_item->>'id','')::uuid;
  if v_id is not null then
    select url, precio into v_url_antes, v_precio_antes from wl_items where id = v_id and espacio = e;
    if not found then raise exception 'no existe'; end if;
  end if;
  if nullif(p_item->>'padre','') is not null and not exists(
       select 1 from wl_items where id = (p_item->>'padre')::uuid and espacio = e and padre is null and id is distinct from v_id) then
    raise exception 'no existe';
  end if;
  if v_id is null then
    insert into wl_items(espacio, dueno, titulo) values (e, coalesce(p_item->>'dueno','a'), '') returning id into v_id;
  end if;
  update wl_items set
    dueno = coalesce(p_item->>'dueno', dueno),
    url = case when p_item ? 'url' then nullif(left(p_item->>'url', 2000),'') else url end,
    titulo = case when p_item ? 'titulo' then left(coalesce(p_item->>'titulo',''), 300) else titulo end,
    imagen = case when p_item ? 'imagen' then nullif(left(p_item->>'imagen', 2000),'') else imagen end,
    tienda = case when p_item ? 'tienda' then left(p_item->>'tienda', 100) else tienda end,
    precio = case when p_item ? 'precio' then nullif(p_item->>'precio','')::numeric else precio end,
    precio_manual = case when p_item ? 'precio' then nullif(p_item->>'precio','') is not null
                         when p_item ? 'precio_manual' then coalesce((p_item->>'precio_manual')::boolean, false) else precio_manual end,
    moneda = coalesce(nullif(p_item->>'moneda',''), moneda),
    descripcion = case when p_item ? 'descripcion' then left(coalesce(p_item->>'descripcion',''), 2000) else descripcion end,
    porque = case when p_item ? 'porque' then left(coalesce(p_item->>'porque',''), 2000) else porque end,
    cuando = coalesce(nullif(p_item->>'cuando',''), cuando),
    fecha = case when p_item ? 'fecha' then nullif(p_item->>'fecha','')::date else fecha end,
    ganas = coalesce(nullif(p_item->>'ganas','')::int, ganas),
    categoria = case when p_item ? 'categoria' then left(coalesce(p_item->>'categoria',''), 60) else categoria end,
    opciones = case when p_item ? 'opciones' then left(coalesce(p_item->>'opciones',''), 300) else opciones end,
    precio_objetivo = case when p_item ? 'precio_objetivo' then nullif(p_item->>'precio_objetivo','')::numeric else precio_objetivo end,
    estado = coalesce(nullif(p_item->>'estado',''), estado),
    reservado_por = case when p_item ? 'reservado_por' then nullif(p_item->>'reservado_por','') else reservado_por end,
    orden = case when p_item ? 'orden' then nullif(p_item->>'orden','')::float8 else orden end,
    padre = case when p_item ? 'padre' then nullif(p_item->>'padre','')::uuid else padre end,
    actualizado = now()
  where id = v_id;
  -- enlace nuevo o cambiado: que el robot lo mire
  if coalesce(p_item->>'url','') <> '' and coalesce(p_item->>'url','') is distinct from coalesce(v_url_antes,'') then
    update wl_items set pendiente = true, error = null where id = v_id;
  end if;
  -- volver al precio de la tienda: que el robot lo mire ya
  if p_item ? 'precio_manual' and not coalesce((p_item->>'precio_manual')::boolean, false) and not (p_item ? 'precio') then
    update wl_items set pendiente = (url is not null) where id = v_id;
  end if;
  -- precio puesto a mano: va al historial
  if p_item ? 'precio' and nullif(p_item->>'precio','') is not null then
    n := (p_item->>'precio')::numeric;
    if v_precio_antes is distinct from n then insert into wl_precios(item, precio) values (v_id, n); end if;
  end if;
  return (select (to_jsonb(i) - 'espacio') || jsonb_build_object('historial', coalesce((select jsonb_agg(jsonb_build_array(p.fecha, p.precio) order by p.fecha) from wl_precios p where p.item = i.id), '[]'::jsonb)) from wl_items i where id = v_id);
end $$;

create or replace function public.wl_borrar(p_codigo text, p_id uuid) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare e uuid := wl__espacio(p_codigo);
begin
  if e is null then raise exception 'no existe'; end if;
  delete from wl_items where id = p_id and espacio = e; return found;
end $$;

-- Volver a mirar un enlace ya
create or replace function public.wl_revisar(p_codigo text, p_id uuid) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare e uuid := wl__espacio(p_codigo);
begin
  if e is null then raise exception 'no existe'; end if;
  update wl_items set pendiente = true, error = null where id = p_id and espacio = e and url is not null; return found;
end $$;

-- ===== Robot del servidor de casa =====
create or replace function public.wl__robot_ok(p_clave text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists(select 1 from wl_robot where clave_hash = encode(digest(coalesce(p_clave,''),'sha256'),'hex'))
$$;
revoke all on function public.wl__robot_ok(text) from public, anon, authenticated;

-- pendientes primero; luego los que llevan más de p_horas sin revisar
create or replace function public.wl_robot_trabajo(p_clave text, p_horas int default 12) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not wl__robot_ok(p_clave) then raise exception 'no'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'url', url, 'pendiente', pendiente, 'tiene_imagen', imagen is not null, 'titulo', titulo) order by pendiente desc, revisado nulls first)
    from (select * from wl_items where url is not null and estado = 'quiero'
          and (padre is null or exists(select 1 from wl_items p where p.id = wl_items.padre and p.estado = 'quiero'))
          and (pendiente or revisado is null or revisado < now() - make_interval(hours => p_horas))
          order by pendiente desc, revisado nulls first limit 40) t), '[]'::jsonb);
end $$;

create or replace function public.wl_robot_poner(p_clave text, p_id uuid, p_datos jsonb) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare n numeric; ult numeric; ult_f timestamptz; it wl_items;
begin
  if not wl__robot_ok(p_clave) then raise exception 'no'; end if;
  update wl_items set
    titulo = case when coalesce(titulo,'') = '' and coalesce(p_datos->>'titulo','') <> '' then left(p_datos->>'titulo', 300) else titulo end,
    descripcion = case when coalesce(descripcion,'') = '' and coalesce(p_datos->>'descripcion','') <> '' then left(p_datos->>'descripcion', 600) else descripcion end,
    imagen = coalesce(imagen, nullif(p_datos->>'imagen','')),
    tienda = coalesce(nullif(tienda,''), nullif(p_datos->>'tienda','')),
    moneda = coalesce(nullif(p_datos->>'moneda',''), moneda),
    precio = case when precio_manual then precio else coalesce(nullif(p_datos->>'precio','')::numeric, precio) end,
    error = case when precio_manual then null else nullif(p_datos->>'error','') end,
    pendiente = false, revisado = now()
  where id = p_id;
  n := nullif(p_datos->>'precio','')::numeric;
  if n is not null and not (select precio_manual from wl_items where id = p_id) then
    select precio, fecha into ult, ult_f from wl_precios where item = p_id order by fecha desc limit 1;
    -- un punto por día como mucho, y siempre que cambie
    if ult is null or ult <> n or ult_f < now() - interval '20 hours' then
      insert into wl_precios(item, precio) values (p_id, n);
    end if;
    -- aviso al móvil si baja un 5 % o más, o si cruza el precio que se quería
    if ult is not null and n < ult then
      select * into it from wl_items where id = p_id;
      if it.estado = 'quiero' and (n <= ult * 0.95 or (it.precio_objetivo is not null and n <= it.precio_objetivo and ult > it.precio_objetivo))
         and not exists (select 1 from wl_items p where p.id = it.padre and p.estado <> 'quiero') then
        insert into wl_avisos(espacio, item, titulo, texto) values (it.espacio, coalesce(it.padre, it.id),
          case when it.precio_objetivo is not null and n <= it.precio_objetivo then 'Ya está al precio que queríais' else 'Ha bajado de precio' end,
          left(coalesce(nullif(it.titulo,''), 'Un deseo'), 70) || ': ' || replace(to_char(ult, 'FM999990.00'), '.', ',') || ' € → ' || replace(to_char(n, 'FM999990.00'), '.', ',') || ' €'
          || coalesce(' en ' || nullif(it.tienda, ''), ''));
      end if;
    end if;
  end if;
  return true;
end $$;

grant execute on function public.wl_crear(text, jsonb), public.wl_ajustes(text, jsonb), public.wl_lista(text, text),
  public.wl_guardar(text, jsonb), public.wl_borrar(text, uuid), public.wl_revisar(text, uuid),
  public.wl_robot_trabajo(text, int), public.wl_robot_poner(text, uuid, jsonb) to anon, authenticated;
