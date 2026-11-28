import { isCatalogRoute, serveCatalog, manageCatalogImage } from "./functions/api/catalog.js";
import { onRequest, onRequestPost } from "./functions/api/contact.js";

export default {
  async fetch(request, env, context) {
    const url = new URL(request.url);
    if (url.pathname === "/api/contact") {
      return request.method === "POST"
        ? onRequestPost({ request, env })
        : onRequest({ request, env });
    }
    if (url.pathname === "/api/catalogo/imagen") return manageCatalogImage(request, env);
    if (isCatalogRoute(url.pathname)) return serveCatalog(request, env, context);
    return env.ASSETS.fetch(request);
  }
};
