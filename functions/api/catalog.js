import { ENV } from "../../src/config/env.js";
import { catalogPath, fallbackCatalogPhoto, renderCatalog, servicePath } from "../../src/services/catalogView.js";

const slugPattern = "[a-z0-9]+(?:-[a-z0-9]+)*";
const detailPattern = new RegExp(`^/servicios/(${slugPattern})/?$`);
const uuidPattern = "[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}";
const validId = new RegExp(`^${uuidPattern}$`);
const mediaPattern = new RegExp(`^/media/servicios/(${uuidPattern})/imagen[.]jpg$`);
const html = "text/html; charset=utf-8";
const xml = "application/xml; charset=utf-8";

async function published(env, params = {}) {
  const api = env.SUPABASE_URL || ENV.SUPABASE_URL;
  const key = env.SUPABASE_ANON_KEY || ENV.SUPABASE_ANON_KEY;
  const url = new URL("/rest/v1/catalogo_publicado", api);
  url.search = new URLSearchParams(params);
  const result = await fetch(url, { headers: { apikey: key }, signal: AbortSignal.timeout(5000) });
  if (!result.ok) throw new Error("Catálogo temporalmente inaccesible");
  const rows = await result.json();
  if (!Array.isArray(rows)) throw new Error("Respuesta de catálogo inválida");
  return rows;
}

const respond = (body, status = 200, type = html) => new Response(body, {
  status,
  headers: { "Content-Type": type, "Cache-Control": "no-store" },
});
const notFound = () => respond("Página no encontrada", 404, "text/plain; charset=utf-8");
const redirect = (location) => new Response(null, {
  status: 301, headers: { Location: location, "Cache-Control": "no-store" },
});
const imageKey = (id, revision) => `catalogo/${id}/${revision}.jpg`;

const imageBucket = "afriends-catalogo-servicios";

let imageReaderSession;

async function imageReaderAuthorization(env) {
  const api = env.SUPABASE_URL || ENV.SUPABASE_URL;
  const apikey = env.SUPABASE_ANON_KEY || ENV.SUPABASE_ANON_KEY;
  const email = env.CATALOG_STORAGE_READER_EMAIL;
  const password = env.CATALOG_STORAGE_READER_PASSWORD;
  if (!email || !password) throw new Error("Faltan las credenciales de lectura");
  if (imageReaderSession?.api === api && imageReaderSession.email === email
    && imageReaderSession.expiresAt > Date.now() + 60_000) return imageReaderSession.authorization;
  const result = await fetch(new URL("/auth/v1/token?grant_type=password", api), {
    method: "POST", headers: { apikey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }), signal: AbortSignal.timeout(5000),
  });
  if (!result.ok) throw new Error("Inicio de sesión de lectura no disponible");
  const { access_token, expires_in } = await result.json();
  if (!access_token || !Number.isFinite(expires_in)) throw new Error("Sesión de lectura inválida");
  imageReaderSession = { api, email, authorization: `Bearer ${access_token}`, expiresAt: Date.now() + expires_in * 1000 };
  return imageReaderSession.authorization;
}

function storageRequest(env, path, { authorization, method = "GET", body } = {}) {
  const api = env.SUPABASE_URL || ENV.SUPABASE_URL;
  const apikey = env.SUPABASE_ANON_KEY || ENV.SUPABASE_ANON_KEY;
  const route = method === "GET" ? "object/authenticated" : "object";
  const headers = { apikey, Authorization: authorization };
  if (body) headers["Content-Type"] = "image/jpeg";
  return fetch(new URL(`/storage/v1/${route}/${imageBucket}/${path}`, api), {
    method, headers, body, signal: AbortSignal.timeout(5000),
  });
}

async function renderCached(origin, item, context) {
  const cache = globalThis.caches?.default;
  const key = new Request(new URL(`/servicios/${item.slug}/?revision=${item.revision}&layout=quote-photos`, origin));
  let markup;
  try { markup = await (await cache?.match(key))?.text(); } catch { /* caché opcional */ }
  if (markup === undefined) {
    markup = renderCatalog(origin, [], item);
    if (cache && context) context.waitUntil(cache.put(key, new Response(markup, {
      headers: { "Cache-Control": "public, max-age=86400", "Content-Type": html },
    })).catch(() => {}));
  }
  return respond(markup);
}

export function isCatalogRoute(path) {
  return path === "/servicios" || path.startsWith(catalogPath)
    || path.startsWith("/media/servicios/") || path === "/sitemap.xml";
}

export async function serveCatalog(request, env, context) {
  const { pathname, origin } = new URL(request.url);
  if (!["GET", "HEAD"].includes(request.method)) {
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  let response;
  try {
    if (pathname === "/servicios") response = redirect(catalogPath);
    else if (pathname === catalogPath) {
      const items = await published(env, { order: "slug.asc" });
      response = respond(renderCatalog(origin, items));
    } else if (pathname === "/sitemap.xml") {
      const [base, items] = await Promise.all([env.ASSETS.fetch(request.method === "HEAD" ? new Request(request.url) : request), published(env)]);
      if (!base.ok) throw new Error("Sitemap base inaccesible");
      const body = await base.text();
      if (!body.includes("</urlset>")) throw new Error("Sitemap base inválido");
      const site = new URL(origin).origin;
      const entries = [catalogPath, ...items.map(({ slug }) => servicePath(slug))];
      response = respond(body.replace("</urlset>", `${entries.map((path) => `  <url><loc>${site}${path}</loc></url>`).join("\n")}\n</urlset>`), 200, xml);
    } else if (detailPattern.test(pathname)) {
      const [, slug] = pathname.match(detailPattern);
      const [item] = await published(env, { paths: `cs.{"${slug}"}`, limit: "1" });
      response = !item ? notFound()
        : pathname !== servicePath(item.slug) ? redirect(servicePath(item.slug))
        : await renderCached(origin, item, context);
    } else if (mediaPattern.test(pathname)) {
      const [, id] = pathname.match(mediaPattern);
      const [item] = await published(env, { id: `eq.${id}`, limit: "1" });
      if (!item) response = notFound();
      else if (!item.image_revision) {
        const fallback = fallbackCatalogPhoto(item);
        if (!fallback) response = notFound();
        else {
          const asset = await env.ASSETS.fetch(new Request(new URL(fallback.path, origin)));
          if (!asset.ok) throw new Error("Foto del servicio inaccesible");
          response = respond(asset.body, 200, "image/jpeg");
        }
      } else {
        if (!validId.test(item.image_revision)) throw new Error("Revisión de imagen inválida");
        let authorization = await imageReaderAuthorization(env);
        let asset = await storageRequest(env, imageKey(id, item.image_revision), { authorization });
        if (asset.status === 401) {
          imageReaderSession = undefined;
          authorization = await imageReaderAuthorization(env);
          asset = await storageRequest(env, imageKey(id, item.image_revision), { authorization });
        }
        if (!asset.ok) throw new Error("Imagen publicada inaccesible");
        response = respond(asset.body, 200, "image/jpeg");
      }
    } else response = notFound();
  } catch {
    response = new Response("Servicio temporalmente no disponible", {
      status: 503, headers: { "Retry-After": "60", "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  if (request.method === "HEAD") {
    await response.body?.cancel();
    return new Response(null, response);
  }
  return response;
}

export async function manageCatalogImage(request, env) {
  if (!["GET", "PUT"].includes(request.method)) return new Response(null, {
    status: 405, headers: { Allow: "GET, PUT" },
  });
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return respond("Sesión requerida", 401);
  try {
    const api = env.SUPABASE_URL || ENV.SUPABASE_URL;
    const apikey = env.SUPABASE_ANON_KEY || ENV.SUPABASE_ANON_KEY;
    const role = await fetch(new URL("/rest/v1/rpc/es_admin", api), {
      method: "POST", headers: { apikey, authorization, "Content-Type": "application/json" },
      body: "{}", signal: AbortSignal.timeout(5000),
    });
    if ([401, 403].includes(role.status)) return respond("Permiso denegado", 403);
    if (!role.ok) throw new Error("Permisos temporalmente inaccesibles");
    if (await role.json() !== true) return respond("Permiso denegado", 403);

    const params = new URL(request.url).searchParams;
    const id = params.get("id") ?? "";
    if (!validId.test(id)) return respond("Ficha inválida", 400);
    if (request.method === "GET") {
      const revision = params.get("revision") ?? "";
      if (!validId.test(revision)) return notFound();
      const asset = await storageRequest(env, imageKey(id, revision), { authorization });
      if (asset.status === 404 || asset.status === 400) return notFound();
      if (!asset.ok) throw new Error("Imagen temporalmente inaccesible");
      return respond(asset.body, 200, "image/jpeg");
    }
    if (request.headers.get("Content-Type") !== "image/jpeg" || !request.body) {
      return respond("Selecciona una imagen JPEG válida", 400);
    }
    const reader = request.body.getReader();
    const body = new Uint8Array(5 * 1024 * 1024);
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > body.length) {
        await reader.cancel();
        return respond("La imagen supera 5 MB", 413);
      }
      body.set(value, size);
      size += value.length;
    }
    if (size < 5 || body[0] !== 255 || body[1] !== 216 || body[2] !== 255
      || body[size - 2] !== 255 || body[size - 1] !== 217) {
      return respond("Selecciona una imagen JPEG válida", 400);
    }
    const revision = crypto.randomUUID();
    const stored = await storageRequest(env, imageKey(id, revision), {
      authorization, method: "POST", body: body.subarray(0, size),
    });
    if (!stored.ok) throw new Error("No se pudo almacenar la revisión");
    return respond(JSON.stringify({ revision }), 201, "application/json");
  } catch {
    return respond("No se pudo guardar la imagen. Intenta de nuevo.", 503);
  }
}
