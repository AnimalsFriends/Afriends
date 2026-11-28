create table public.catalogo_fichas (
  id uuid primary key default gen_random_uuid(),
  opcion_id text unique,
  servicio_codigo text references public.servicios(codigo) on update cascade on delete set null,
  borrador jsonb not null,
  imagen_borrador uuid,
  borrador_version integer not null default 1,
  publicado_id uuid,
  slug_borrador text not null check (slug_borrador ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug_borrador) <= 100)
);

create table public.catalogo_revisiones (
  id uuid primary key default gen_random_uuid(),
  ficha_id uuid not null references public.catalogo_fichas(id),
  slug text not null,
  contenido jsonb not null,
  imagen uuid,
  unique (ficha_id, id)
);

alter table public.catalogo_fichas add foreign key (id, publicado_id)
  references public.catalogo_revisiones(ficha_id, id);

create table public.catalogo_urls (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 100),
  ficha_id uuid not null references public.catalogo_fichas(id)
);
create index on public.catalogo_urls(ficha_id);

alter table public.catalogo_fichas enable row level security;
alter table public.catalogo_revisiones enable row level security;
alter table public.catalogo_urls enable row level security;

revoke all on public.catalogo_fichas, public.catalogo_revisiones, public.catalogo_urls from public, anon, authenticated;
grant select, insert, update on public.catalogo_fichas to authenticated;
grant select, insert on public.catalogo_revisiones, public.catalogo_urls to authenticated;

create policy catalogo_admin on public.catalogo_fichas for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));
create policy catalogo_admin on public.catalogo_revisiones for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));
create policy catalogo_admin on public.catalogo_urls for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

-- La vista omite deliberadamente las relaciones operativas, borradores y datos internos.
-- Publicar proyecta solo el contenido editorial validado.
create view public.catalogo_publicado with (security_barrier = true) as
select f.id, r.id as revision, r.slug, r.imagen as image_revision,
       r.contenido->>'image_alt' as image_alt,
       jsonb_build_object(
         'title', r.contenido->'title', 'description', r.contenido->'description',
         'request', r.contenido->'request', 'includes', r.contenido->'includes',
         'conditions', r.contenido->'conditions', 'faq', r.contenido->'faq'
       ) as content,
       array(select u.slug from public.catalogo_urls u where u.ficha_id = f.id) as paths
from public.catalogo_fichas f
join public.catalogo_revisiones r on r.id = f.publicado_id and r.ficha_id = f.id;

revoke all on public.catalogo_publicado from public, anon, authenticated;
grant select on public.catalogo_publicado to anon, authenticated;

create function public.catalogo_editar(
  ficha uuid, version integer, accion text, ruta text default null,
  datos jsonb default null, imagen uuid default null, opcion text default null,
  servicio text default null
) returns public.catalogo_fichas language plpgsql security invoker set search_path = '' as $$
declare
  actual public.catalogo_fichas;
  revision uuid;
  pregunta jsonb;
begin
  if not public.es_admin() then raise exception 'Permiso denegado' using errcode = '42501'; end if;
  select * into actual from public.catalogo_fichas where id = ficha for update;
  if not found then
    if accion is distinct from 'guardar' or version is distinct from 0 then
      raise exception 'Ficha inexistente o modificada' using errcode = 'PT409';
    end if;
    insert into public.catalogo_fichas(id, slug_borrador, borrador, imagen_borrador, opcion_id, servicio_codigo)
      values (ficha, ruta, datos, imagen, opcion, servicio) returning * into actual;
    return actual;
  end if;

  if actual.borrador_version is distinct from version then
    raise exception 'La ficha cambió. Vuelve a cargarla antes de continuar.' using errcode = 'PT409';
  end if;
  if accion = 'guardar' then
    update public.catalogo_fichas set slug_borrador = ruta, borrador = datos, imagen_borrador = imagen,
      borrador_version = version + 1 where id = ficha returning * into actual;
  elsif accion = 'retirar' then
    update public.catalogo_fichas set publicado_id = null, borrador_version = version + 1
      where id = ficha returning * into actual;
  elsif accion = 'publicar' then
    datos := actual.borrador;
    if coalesce(length(trim(datos->>'title')), 0) not between 1 and 140
       or coalesce(length(trim(datos->>'description')), 0) not between 1 and 320
       or coalesce(length(trim(datos->>'request')), 0) not between 1 and 1500
       or jsonb_typeof(datos->'includes') is distinct from 'array'
       or jsonb_typeof(datos->'conditions') is distinct from 'array'
       or jsonb_typeof(datos->'faq') is distinct from 'array'
       or (actual.imagen_borrador is not null and coalesce(length(trim(datos->>'image_alt')), 0) = 0)
    then raise exception 'Completa los datos de publicación' using errcode = '22023'; end if;

    if exists (select 1 from jsonb_array_elements((datos->'includes') || (datos->'conditions')) x
               where jsonb_typeof(x) <> 'string') then
      raise exception 'Las condiciones y elementos incluidos deben ser texto' using errcode = '22023';
    end if;
    for pregunta in select value from jsonb_array_elements(datos->'faq') loop
      if coalesce(length(trim(pregunta->>'question')), 0) = 0
         or coalesce(length(trim(pregunta->>'answer')), 0) = 0 then
        raise exception 'Completa cada pregunta y respuesta' using errcode = '22023';
      end if;
    end loop;

    insert into public.catalogo_urls(slug, ficha_id) values (actual.slug_borrador, ficha)
      on conflict (slug) do nothing;
    if not exists (select 1 from public.catalogo_urls where slug = actual.slug_borrador and ficha_id = ficha) then
      raise exception 'Esta URL pertenece a otra ficha' using errcode = 'PT409';
    end if;
    insert into public.catalogo_revisiones(ficha_id, slug, imagen, contenido)
      values (ficha, actual.slug_borrador, actual.imagen_borrador,
              jsonb_build_object('title', datos->>'title', 'description', datos->>'description',
                'request', datos->>'request', 'image_alt', datos->>'image_alt',
                'includes', datos->'includes', 'conditions', datos->'conditions',
                'faq', (select coalesce(jsonb_agg(jsonb_build_object('question', x->>'question', 'answer', x->>'answer')), '[]'::jsonb)
                        from jsonb_array_elements(datos->'faq') x)))
      returning id into revision;
    update public.catalogo_fichas set publicado_id = revision, borrador_version = version + 1
      where id = ficha returning * into actual;
  else
    raise exception 'Acción inválida' using errcode = '22023';
  end if;
  return actual;
end;
$$;
revoke all on function public.catalogo_editar(uuid,integer,text,text,jsonb,uuid,text,text) from public, anon;
grant execute on function public.catalogo_editar(uuid,integer,text,text,jsonb,uuid,text,text) to authenticated;

-- Las fichas iniciales quedan como borradores para revisión editorial.
-- Los enlaces con el cotizador y la agenda aprovechan claves ya existentes.
insert into public.catalogo_fichas(opcion_id, servicio_codigo, slug_borrador, borrador)
select opcion, s.codigo, ruta,
  jsonb_build_object('title', titulo, 'description', descripcion, 'request', solicitud,
                     'includes', incluidos, 'conditions', '[]'::jsonb, 'faq', preguntas)
from (values
  (null, null, 'guarderia-canina', 'Guardería canina',
   'Guardería canina de Animal’s Friends en Chía.',
   'Escríbenos con la fecha en la que necesitas el servicio para consultar disponibilidad y requisitos.',
   '[]'::jsonb, '[]'::jsonb),
  ('colegio-ruta', 'colegio', 'colegio-canino-con-ruta', 'Colegio canino con ruta',
   'Socialización guiada y actividades cognitivas con ruta canina.',
   'Escríbenos con tu ubicación y los días de interés para consultar cobertura y disponibilidad.',
   '["Ruta canina", "Socialización guiada", "Actividades cognitivas"]'::jsonb,
   '[{"question":"¿El colegio incluye transporte?","answer":"Sí, incluye ruta canina. Consulta la cobertura para tu dirección por WhatsApp."}]'::jsonb),
  ('hotel-noche', 'hotel', 'hotel-canino', 'Hotel canino',
   'Alojamiento para perros durante tus viajes.',
   'Escríbenos con las fechas de entrada y salida para consultar disponibilidad y condiciones de la estancia.',
   '["Alojamiento", "Monitoreo y fotos diarias"]'::jsonb, '[]'::jsonb),
  ('corte-raza', 'peluqueria', 'bano-y-peluqueria-canina', 'Baño y peluquería canina',
   'Baño y cuidado del pelaje para perros en Chía.',
   'Escríbenos con la raza y el tipo de pelaje de tu perro para consultar las opciones de baño y corte.',
   '["Baño", "Corte y peluquería por raza"]'::jsonb, '[]'::jsonb),
  (null, null, 'adiestramiento-canino', 'Adiestramiento canino',
   'Consulta las opciones de adiestramiento canino de Animal’s Friends en Chía.',
   'Cuéntanos por WhatsApp qué te gustaría trabajar con tu perro para consultar opciones y disponibilidad.',
   '[]'::jsonb, '[]'::jsonb),
  (null, null, 'atencion-veterinaria', 'Atención veterinaria',
   'Consulta las opciones de atención veterinaria de Animal’s Friends en Chía.',
   'Escríbenos para consultar el tipo de atención disponible y cómo solicitar una cita.',
   '[]'::jsonb, '[]'::jsonb)
) as fichas(opcion, codigo, ruta, titulo, descripcion, solicitud, incluidos, preguntas)
left join public.servicios s on s.codigo = fichas.codigo
on conflict (opcion_id) do nothing;
