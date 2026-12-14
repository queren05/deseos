-- Entrar con usuario y contraseña. Cada espacio tiene como mucho dos usuarios (a y b).
-- Las contraseñas se guardan con bcrypt; las sesiones e invitaciones, solo su sha256.
create table if not exists public.wl_usuarios (
  usuario text primary key,                       -- en minúsculas
  clave_hash text not null,
  espacio uuid not null references public.wl_espacios(id) on delete cascade,
  quien text not null check (quien in ('a','b')),
  fallos int not null default 0,
  bloqueado_hasta timestamptz,
  creado timestamptz not null default now(),
  unique (espacio, quien)
);
create table if not exists public.wl_sesiones (
  token_hash text primary key,
  espacio uuid not null references public.wl_espacios(id) on delete cascade,
  quien text not null check (quien in ('a','b')),
  tipo text not null check (tipo in ('sesion','invita')),
  creado timestamptz not null default now(),
  caduca timestamptz not null
);
alter table public.wl_usuarios enable row level security;
alter table public.wl_sesiones enable row level security;
revoke all on public.wl_usuarios, public.wl_sesiones from anon, authenticated;

-- Ahora el «código» puede ser el código antiguo del enlace o una sesión
create or replace function public.wl__espacio(p_codigo text) returns uuid
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(
    (select id from wl_espacios where codigo_hash = encode(digest(coalesce(p_codigo,''), 'sha256'), 'hex')),
    (select espacio from wl_sesiones where token_hash = encode(digest(coalesce(p_codigo,''), 'sha256'), 'hex')
       and tipo = 'sesion' and caduca > now()))
$$;
revoke all on function public.wl__espacio(text) from public, anon, authenticated;

create or replace function public.wl__token(p_espacio uuid, p_quien text, p_tipo text, p_dura interval) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare t text := encode(gen_random_bytes(24), 'hex');
begin
  insert into wl_sesiones(token_hash, espacio, quien, tipo, caduca)
  values (encode(digest(t,'sha256'),'hex'), p_espacio, p_quien, p_tipo, now() + p_dura);
  return t;
end $$;
revoke all on function public.wl__token(uuid, text, text, interval) from public, anon, authenticated;

create or replace function public.wl__nuevo_usuario(p_espacio uuid, p_quien text, p_usuario text, p_clave text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare u text := lower(trim(coalesce(p_usuario,'')));
begin
  if u !~ '^[a-z0-9._-]{3,30}$' then raise exception 'Usuario no válido: de 3 a 30 letras o números, sin espacios'; end if;
  if length(coalesce(p_clave,'')) < 6 then raise exception 'La contraseña tiene que tener al menos 6 caracteres'; end if;
  if exists(select 1 from wl_usuarios where usuario = u) then raise exception 'Ese usuario ya existe'; end if;
  if exists(select 1 from wl_usuarios where espacio = p_espacio and quien = p_quien) then raise exception 'Esta persona ya tiene usuario'; end if;
  insert into wl_usuarios(usuario, clave_hash, espacio, quien) values (u, crypt(p_clave, gen_salt('bf', 10)), p_espacio, p_quien);
end $$;
revoke all on function public.wl__nuevo_usuario(uuid, text, text, text) from public, anon, authenticated;

-- Crear cuenta nueva: espacio + usuario de la persona a
create or replace function public.wl_alta(p_usuario text, p_clave text, p_ajustes jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare e uuid;
begin
  if (select count(*) from wl_espacios where creado > now() - interval '1 hour') > 20 then raise exception 'Demasiadas cuentas nuevas, prueba en un rato'; end if;
  insert into wl_espacios(codigo_hash, ajustes) values (encode(gen_random_bytes(32),'hex'), coalesce(p_ajustes,'{}')) returning id into e;
  perform wl__nuevo_usuario(e, 'a', p_usuario, p_clave);
  return jsonb_build_object('token', wl__token(e, 'a', 'sesion', interval '1 year'), 'quien', 'a');
end $$;

create or replace function public.wl_entrar(p_usuario text, p_clave text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r wl_usuarios;
begin
  select * into r from wl_usuarios where usuario = lower(trim(coalesce(p_usuario,'')));
  if r.usuario is null then perform crypt('x', gen_salt('bf', 10)); raise exception 'Usuario o contraseña incorrectos'; end if;
  if r.bloqueado_hasta > now() then raise exception 'Demasiados intentos. Espera unos minutos'; end if;
  if r.clave_hash <> crypt(coalesce(p_clave,''), r.clave_hash) then
    update wl_usuarios set fallos = fallos + 1,
      bloqueado_hasta = case when fallos + 1 >= 5 then now() + interval '15 minutes' end
    where usuario = r.usuario;
    raise exception 'Usuario o contraseña incorrectos';
  end if;
  update wl_usuarios set fallos = 0, bloqueado_hasta = null where usuario = r.usuario;
  delete from wl_sesiones where caduca < now();
  return jsonb_build_object('token', wl__token(r.espacio, r.quien, 'sesion', interval '1 year'), 'quien', r.quien);
end $$;

create or replace function public.wl_salir(p_token text) returns boolean
language sql security definer set search_path = public, extensions as $$
  delete from wl_sesiones where token_hash = encode(digest(coalesce(p_token,''),'sha256'),'hex') and tipo = 'sesion' returning true
$$;

-- Qué personas tienen ya usuario (y el nombre de usuario de cada una)
create or replace function public.wl_usuarios_de(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare e uuid := wl__espacio(p_codigo);
begin
  if e is null then raise exception 'no existe'; end if;
  return jsonb_build_object(
    'a', (select usuario from wl_usuarios where espacio = e and quien = 'a'),
    'b', (select usuario from wl_usuarios where espacio = e and quien = 'b'));
end $$;

-- Para listas creadas con el enlace antiguo: ponerse usuario
create or replace function public.wl_registro(p_codigo text, p_quien text, p_usuario text, p_clave text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare e uuid := wl__espacio(p_codigo);
begin
  if e is null then raise exception 'no existe'; end if;
  if p_quien not in ('a','b') then raise exception 'persona no válida'; end if;
  perform wl__nuevo_usuario(e, p_quien, p_usuario, p_clave);
  return jsonb_build_object('token', wl__token(e, p_quien, 'sesion', interval '1 year'), 'quien', p_quien);
end $$;

-- Invitación para que la otra persona se cree su usuario (vale 14 días)
create or replace function public.wl_invitacion(p_codigo text, p_quien text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare e uuid := wl__espacio(p_codigo);
begin
  if e is null then raise exception 'no existe'; end if;
  if p_quien not in ('a','b') then raise exception 'persona no válida'; end if;
  if exists(select 1 from wl_usuarios where espacio = e and quien = p_quien) then raise exception 'Esta persona ya tiene usuario'; end if;
  delete from wl_sesiones where espacio = e and quien = p_quien and tipo = 'invita';
  return wl__token(e, p_quien, 'invita', interval '14 days');
end $$;

create or replace function public.wl_invitado(p_inv text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare s wl_sesiones;
begin
  select * into s from wl_sesiones where token_hash = encode(digest(coalesce(p_inv,''),'sha256'),'hex') and tipo = 'invita' and caduca > now();
  if s.espacio is null then raise exception 'Esta invitación ya no vale'; end if;
  return jsonb_build_object('quien', s.quien, 'ajustes', (select ajustes from wl_espacios where id = s.espacio));
end $$;

create or replace function public.wl_registro_inv(p_inv text, p_usuario text, p_clave text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare s wl_sesiones;
begin
  select * into s from wl_sesiones where token_hash = encode(digest(coalesce(p_inv,''),'sha256'),'hex') and tipo = 'invita' and caduca > now();
  if s.espacio is null then raise exception 'Esta invitación ya no vale'; end if;
  perform wl__nuevo_usuario(s.espacio, s.quien, p_usuario, p_clave);
  delete from wl_sesiones where token_hash = s.token_hash;
  return jsonb_build_object('token', wl__token(s.espacio, s.quien, 'sesion', interval '1 year'), 'quien', s.quien);
end $$;

create or replace function public.wl_cambiar_clave(p_codigo text, p_quien text, p_vieja text, p_nueva text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare e uuid := wl__espacio(p_codigo); r wl_usuarios;
begin
  if e is null then raise exception 'no existe'; end if;
  select * into r from wl_usuarios where espacio = e and quien = p_quien;
  if r.usuario is null or r.clave_hash <> crypt(coalesce(p_vieja,''), r.clave_hash) then raise exception 'La contraseña actual no es correcta'; end if;
  if length(coalesce(p_nueva,'')) < 6 then raise exception 'La contraseña tiene que tener al menos 6 caracteres'; end if;
  update wl_usuarios set clave_hash = crypt(p_nueva, gen_salt('bf', 10)) where usuario = r.usuario;
  return true;
end $$;

grant execute on function public.wl_alta(text, text, jsonb), public.wl_entrar(text, text), public.wl_salir(text),
  public.wl_usuarios_de(text), public.wl_registro(text, text, text, text), public.wl_invitacion(text, text),
  public.wl_invitado(text), public.wl_registro_inv(text, text, text), public.wl_cambiar_clave(text, text, text, text)
  to anon, authenticated;
