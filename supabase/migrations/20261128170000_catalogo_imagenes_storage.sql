insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('afriends-catalogo-servicios', 'afriends-catalogo-servicios', false, 5242880, array['image/jpeg']);

create policy catalogo_imagen_insert_admin on storage.objects
for insert to authenticated
with check (
  bucket_id = 'afriends-catalogo-servicios'
  and (select public.es_admin())
  and name ~ '^catalogo/[a-f0-9-]{36}/[a-f0-9-]{36}[.]jpg$'
);

create policy catalogo_imagen_lectura_admin on storage.objects
for select to authenticated
using (
  bucket_id = 'afriends-catalogo-servicios'
  and (select public.es_admin())
);

create policy catalogo_imagen_lectura_publicada on storage.objects
for select to authenticated
using (
  bucket_id = 'afriends-catalogo-servicios'
  and (select auth.jwt() -> 'app_metadata' ->> 'catalogo_storage_reader') = 'true'
  and exists (
    select 1 from public.catalogo_publicado p
    where storage.objects.name = 'catalogo/' || p.id::text || '/' || p.image_revision::text || '.jpg'
  )
);
