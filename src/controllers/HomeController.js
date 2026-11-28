/**
 * CONTROLADOR: página de inicio. Conecta modelo -> vistas de la home.
 * (El header, footer y WhatsApp flotante los maneja LayoutController;
 *  el cotizador y el formulario tienen sus propios controladores.)
 */
import { ServicesView } from "../views/ServicesView.js";
import { mount } from "../utils/dom.js";
import { db, isSupabaseConfigured } from "../services/supabase.js";

const SERVICE_SLUGS = {
  banos: "bano-y-peluqueria-canina",
  colegio: "colegio-canino-con-ruta",
  hotel: "hotel-canino",
  peluqueria: "bano-y-peluqueria-canina",
  guarderia: "guarderia-canina",
  adiestramiento: "adiestramiento-canino",
  veterinaria: "atencion-veterinaria",
};

export class HomeController {
  constructor({ servicesList }) {
    this.servicesList = servicesList;
  }

  render({ categorias, negocio }) {
    mount(this.servicesList, ServicesView.cards(categorias, negocio.moneda));
    this.servicesList.setAttribute("aria-busy", "false");
    if (isSupabaseConfigured()) void this.linkPublishedServices();
  }

  async linkPublishedServices() {
    let entries;
    try {
      entries = await db.select("catalogo_publicado", "select=slug,paths,title:content->>title");
    } catch {
      return;
    }
    if (!Array.isArray(entries)) return;

    const byPath = new Map();
    const published = [];
    for (const entry of entries) {
      if (typeof entry?.slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.slug)) continue;
      byPath.set(entry.slug, entry.slug);
      published.push(entry);
      for (const alias of Array.isArray(entry.paths) ? entry.paths : []) byPath.set(alias, entry.slug);
    }

    const linked = new Set();
    for (const card of this.servicesList.querySelectorAll("[data-category]")) {
      const slug = byPath.get(SERVICE_SLUGS[card.dataset.category]);
      const actions = card.querySelector(".card__actions");
      if (!slug || !actions) continue;
      linked.add(slug);
      if (actions.querySelector("[data-service-info]")) continue;

      const link = card.ownerDocument.createElement("a");
      link.className = "card__link";
      link.dataset.serviceInfo = "";
      link.href = `/servicios/${slug}/`;
      link.textContent = "Más información →";
      link.setAttribute("aria-label", `Más información sobre ${card.querySelector(".card__title").textContent}`);
      actions.append(link);
    }

    this.servicesList.querySelectorAll("[data-catalog-extra]").forEach((item) => item.remove());
    this.servicesList.insertAdjacentHTML("beforeend", ServicesView.extraCards(
      published.filter(({ slug, title }) => !linked.has(slug) && typeof title === "string" && title.trim()),
    ));
  }

  renderError() {
    mount(this.servicesList, '<li class="state-msg">No pudimos cargar los servicios. Escríbenos por WhatsApp y te ayudamos.</li>');
    this.servicesList.setAttribute("aria-busy", "false");
  }
}
