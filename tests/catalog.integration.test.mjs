import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import worker from "../worker.js";
import { catalogQuoteState } from "../src/catalogQuote.js";
import { SiteConfigModel } from "../src/models/SiteConfigModel.js";
import { QuoteModel } from "../src/models/QuoteModel.js";

const pilot = {
  title: "Colegio canino con ruta",
  description: "Socialización guiada y actividades cognitivas con ruta canina.",
  request: "Escríbenos para consultar la cobertura y los días disponibles.",
  includes: ["Ruta canina", "Socialización guiada", "Actividades cognitivas"],
  conditions: [], faq: [], image_alt: "Colegio canino con ruta",
};
const id = "10000000-0000-0000-0000-000000000001";
const image = "20000000-0000-0000-0000-000000000001";
const replacement = "20000000-0000-0000-0000-000000000002";
const origin = "http://localhost:8787";
const migration = new URL("../supabase/migrations/20261128142741_catalogo_servicios.sql", import.meta.url);

test("Publicación aislada desde Postgres hasta el Worker", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated;
  `);
  const roles = new URL("../supabase/migrations/20261007100000_fase1_roles_y_catalogos.sql", import.meta.url);
  await db.exec(await readFile(roles, "utf8"));
  await db.exec(await readFile(migration, "utf8"));
  await db.exec(`
    delete from catalogo_fichas where opcion_id = 'colegio-ruta';
    insert into auth.users values ('${id}');
    insert into public.empleados(user_id, nombre, rol) values ('${id}', 'Admin de prueba', 'admin');
  `);

  async function asRole(role, action) {
    return db.transaction(async (tx) => {
      await tx.exec(`set local role ${role}`);
      return action(tx);
    });
  }
  const edit = (version, action, slug = null, body = null, revision = null) =>
    asRole("authenticated", (tx) => tx.query(
      "select * from public.catalogo_editar($1,$2,$3,$4,$5,$6,'colegio-ruta','colegio')",
      [id, version, action, slug, body, revision],
    ));

  let unavailable = false;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (unavailable) return new Response(null, { status: 503 });
    const { pathname, searchParams } = new URL(url);
    if (pathname === "/auth/v1/token") return Response.json({ access_token: "storage-test-token", expires_in: 3600 });
    if (pathname.startsWith("/storage/v1/")) {
      assert.equal(options.headers.Authorization, "Bearer storage-test-token");
      assert.match(pathname, new RegExp(`^/storage/v1/object/authenticated/afriends-catalogo-servicios/catalogo/${id}/`));
      const body = photos.get(pathname.split("/").at(-1).replace(".jpg", ""));
      return new Response(body ?? null, { status: body ? 200 : 404 });
    }
    const { rows } = await asRole("anon", (tx) => {
      if (searchParams.has("id")) {
        return tx.query("select * from catalogo_publicado where id = $1", [searchParams.get("id").slice(3)]);
      }
      if (searchParams.has("paths")) {
        const slug = searchParams.get("paths").match(/"(.*)"/)[1];
        return tx.query("select * from catalogo_publicado where paths @> array[$1::text]", [slug]);
      }
      return tx.query("select * from catalogo_publicado order by slug");
    });
    return Response.json(rows);
  });
  const binary = await readFile(new URL("../assets/img/services/colegio-canina.avif", import.meta.url));
  const secondImage = await readFile(new URL("../assets/img/services/hotel-canino.avif", import.meta.url));
  const photos = new Map([[image, binary], [replacement, secondImage]]);
  const env = {
    SUPABASE_URL: "http://isolated.invalid", SUPABASE_ANON_KEY: "local",
    CATALOG_STORAGE_READER_EMAIL: "reader@example.invalid", CATALOG_STORAGE_READER_PASSWORD: "local",
    ASSETS: { fetch: (request) => new URL(request.url).pathname === "/assets/img/services/colegio-canina.avif"
      ? new Response(binary, { headers: { "Content-Type": "image/avif" } })
      : new Response("<urlset></urlset>") },
  };
  const get = (path) => worker.fetch(new Request(origin + path), env);
  const path = "/servicios/colegio-canino-con-ruta/";
  const media = `/media/servicios/${id}/imagen.jpg`;
  await assert.rejects(edit(0, "guardar", "colegio-canino-con-ruta", pilot, image), /Permiso denegado/);
  await db.exec(`set request.jwt.claim.sub = '${id}'`);
  await edit(0, "guardar", "colegio-canino-con-ruta", pilot, image);
  await assert.rejects(asRole("anon", (tx) => tx.query("select borrador from catalogo_fichas")), /permission denied/);
  assert.equal((await get(path)).status, 404);
  assert.equal((await get(media)).status, 404);
  await edit(1, "publicar");
  const catalog = await get("/servicios/");
  assert.equal(catalog.status, 200);
  assert.ok((await catalog.text()).includes(`href="${path}"`));
  const page = await get(path);
  assert.equal(page.status, 200);
  const markup = await page.text();
  assert.match(markup, /Selecciona los servicios para tu mascota/);
  assert.match(markup, /src="\/src\/catalogQuote\.js"/);
  assert.match(markup, /data-service-paths="colegio-canino-con-ruta/);
  assert.ok(markup.includes(`rel="canonical" href="${origin}${path}"`));
  assert.match(markup, /<h1>Colegio canino con ruta<\/h1>/);
  assert.match(markup, /wa\.me\/573123044174\?text=.*Colegio%20canino%20con%20ruta/);
  assert.ok((await (await get("/sitemap.xml")).text()).includes(origin + path));
  const jpg = await get(media);
  assert.equal(jpg.status, 200);
  assert.equal(jpg.headers.get("Content-Type"), "image/jpeg");
  assert.deepEqual(Buffer.from(await jpg.arrayBuffer()), binary);
  await edit(2, "guardar", "colegio-canino-con-ruta", { ...pilot, title: "Nuevo título" }, replacement);
  assert.match(await (await get(path)).text(), /<h1>Colegio canino con ruta<\/h1>/);
  assert.deepEqual(Buffer.from(await (await get(media)).arrayBuffer()), binary);
  await assert.rejects(edit(2, "publicar"), /La ficha cambió/);
  await edit(3, "publicar");
  assert.match(await (await get(path)).text(), /<h1>Nuevo título<\/h1>/);
  assert.deepEqual(Buffer.from(await (await get(media)).arrayBuffer()), secondImage);
  photos.delete(replacement);
  assert.equal((await get(media)).status, 503);
  await edit(4, "guardar", "colegio-con-transporte", pilot, image);
  await edit(5, "publicar");
  const alias = await get(path);
  assert.equal(alias.status, 301);
  assert.equal(alias.headers.get("Location"), "/servicios/colegio-con-transporte/");
  assert.equal((await get(media)).status, 200);
  await edit(6, "retirar");
  assert.equal((await get(path)).status, 404);
  assert.equal((await get(media)).status, 404);
  assert.doesNotMatch(await (await get("/sitemap.xml")).text(), /colegio/);
  await edit(7, "publicar");
  assert.equal((await get("/servicios/colegio-con-transporte/")).status, 200);
  await edit(8, "guardar", "colegio-con-transporte", pilot);
  await edit(9, "publicar");
  const fallback = await get(media);
  assert.equal(fallback.status, 200);
  assert.equal(fallback.headers.get("Content-Type"), "image/jpeg");
  assert.deepEqual(Buffer.from(await fallback.arrayBuffer()), binary);
  const fallbackPage = await (await get("/servicios/colegio-con-transporte/")).text();
  assert.ok(fallbackPage.includes(`src="/assets/img/services/colegio-canina.avif"`));
  assert.match(fallbackPage, /Perros participando en actividades del colegio canino/);
  await db.exec("update empleados set activo = false");
  await assert.rejects(edit(10, "retirar"), /Permiso denegado/);
  unavailable = true;
  assert.equal((await get(path)).status, 503);
  assert.equal((await get(media)).status, 503);
  assert.equal((await get("/sitemap.xml")).status, 503);
});

test("el cotizador reutiliza la categoría asociada y permite consultas de fichas sin tarifa", () => {
  const defaults = SiteConfigModel.fromDefaults();
  const hotel = catalogQuoteState(defaults, ["hotel-canino"], "Hotel canino");
  assert.equal(hotel.categorias[0].id, "hotel");
  assert.equal(hotel.categorias[0].servicios, defaults.categorias.find(({ id }) => id === "hotel").servicios);
  const school = catalogQuoteState(defaults, ["colegio-nuevo", "colegio-canino-con-ruta"], "Colegio canino");
  assert.equal(school.categorias[0].id, "colegio");
  assert.equal(catalogQuoteState(defaults, ["bano-canino"], "Baño canino").categorias[0].id, "banos");
  assert.equal(catalogQuoteState(defaults, ["peluqueria-canina"], "Peluquería canina").categorias[0].id, "peluqueria");
  const combined = catalogQuoteState(defaults, ["bano-y-peluqueria-canina"], "Baño y peluquería canina");
  assert.deepEqual(combined.categorias.map(({ id }) => id), ["banos-peluqueria"]);
  const vet = catalogQuoteState(defaults, ["atencion-veterinaria"], "Atención veterinaria");
  const option = vet.categorias[0];
  const quote = new QuoteModel(vet);
  quote.setService(option.id, option.servicios[0].id, true);
  assert.equal(quote.items[0].price, null);
  assert.match(decodeURIComponent(quote.url()), /Atención veterinaria/);
  assert.equal(vet.categorias.length, 1);
});
