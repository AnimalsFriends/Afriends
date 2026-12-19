/**
 * CONTROLADOR: página de inicio. Conecta modelo -> vistas de la home.
 * (El header, footer y WhatsApp flotante los maneja LayoutController;
 *  el cotizador y el formulario tienen sus propios controladores.)
 */
import { ServicesView } from "../views/ServicesView.js";
import { mount } from "../utils/dom.js";
import { db, isSupabaseConfigured } from "../services/supabase.js";

const COMBINED_GROOMING_SLUG = "bano-y-peluqueria-canina";
const CATEGORY_OPTIONS = {
  "guarderia-canina": ["guarderia"],
  "colegio-canino-con-ruta": ["colegio"],
  "hotel-canino": ["hotel"],
  "bano-canino": ["banos"],
  "peluqueria-canina": ["peluqueria"],
  "bano-y-peluqueria-canina": ["banos-peluqueria"],
  "adiestramiento-canino": ["adiestramiento", "entrenamiento"],
  "atencion-veterinaria": ["veterinaria"],
};
const CATALOG_QUERY = "select=id,slug,paths,image_revision,image_alt,title:content->>title,description:content->>description";
const SERVICE_SLUGS = {
  banos: "bano-canino",
  colegio: "colegio-canino-con-ruta",
  hotel: "hotel-canino",
  peluqueria: "peluqueria-canina",
  guarderia: "guarderia-canina",
  adiestramiento: "adiestramiento-canino",
  veterinaria: "atencion-veterinaria",
};

export class HomeController {
  constructor({ servicesList }) {
    this.servicesList = servicesList;
    this.catalogPromise = null;
  }

  render({ categorias, negocio }) {
    mount(this.servicesList, ServicesView.cards(categorias, negocio.moneda));
    this.servicesList.setAttribute("aria-busy", "false");
    if (isSupabaseConfigured()) void this.linkPublishedServices();
  }

  loadCatalog() {
    if (!this.catalogPromise) {
      this.catalogPromise = db.select("catalogo_publicado", CATALOG_QUERY)
        .then((entries) => Array.isArray(entries) ? entries : [])
        .catch(() => []);
    }
    return this.catalogPromise;
  }

  async quoteState(state) {
    const entries = await this.loadCatalog();
    const categories = [...state.categorias];
    const known = new Set(categories.map(({ id }) => id));
    const accessoryAvailable = entries.some(({ slug, title }) =>
      slug === "guarderia-canina" && typeof title === "string" && title.trim(),
    );

    for (const entry of entries) {
      if (typeof entry?.slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.slug)) continue;
      const candidates = CATEGORY_OPTIONS[entry.slug] ?? [];
      const missing = candidates.filter((id) => !known.has(id));
      if (!missing.length) continue;
      const id = missing[0];
      const title = typeof entry.title === "string" && entry.title.trim() ? entry.title.trim() : id;
      categories.push({ id, tipo: "normal", pestana: title, tituloPanel: title,
        descripcionPanel: entry.description || "",
        servicios: [{ id: entry.slug, nombre: title, tipoPrecio: "cotizar", precio: null }] });
      known.add(id);
    }

    if (accessoryAvailable && !known.has("accesorios")) {
      categories.push({ id: "accesorios", tipo: "normal", pestana: "Accesorios",
        tituloPanel: "Accesorios para mascotas",
        servicios: [{ id: "accesorios", nombre: "Accesorios para mascotas", tipoPrecio: "cotizar", precio: null }] });
    }
    const categoryOrder = ["banos", "colegio", "hotel", "peluqueria", "guarderia", "banos-peluqueria", "adiestramiento", "veterinaria", "accesorios"];
    categories.sort((a, b) => categoryOrder.indexOf(a.id) - categoryOrder.indexOf(b.id));
    return { ...state, categorias: categories };
  }

  async linkPublishedServices() {
    const entries = await this.loadCatalog();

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
      const { category } = card.dataset;
      const combined = category === "banos" || category === "peluqueria";
      const slug = byPath.get(SERVICE_SLUGS[category])
        ?? (combined ? byPath.get(COMBINED_GROOMING_SLUG) : undefined);
      if (!slug) continue;
      linked.add(slug);

      let actions = card.querySelector(".card__actions");
      if (!actions) {
        actions = card.ownerDocument.createElement("div");
        actions.className = "card__actions";
        const quoteLink = card.querySelector(":scope > .card__link");
        if (quoteLink) {
          quoteLink.after(actions);
          actions.append(quoteLink);
        } else {
          card.append(actions);
        }
      }

      const existing = actions.querySelector("[data-service-info]");
      if (existing) {
        existing.href = `/servicios/${slug}/`;
        continue;
      }

      const link = card.ownerDocument.createElement("a");
      link.className = "card__link";
      link.dataset.serviceInfo = "";
      link.href = `/servicios/${slug}/`;
      link.textContent = "Ver detalles del servicio";
      link.setAttribute("aria-label", `Más información sobre ${card.querySelector(".card__title").textContent}`);
      actions.append(link);
    }

    if (linked.has(byPath.get(SERVICE_SLUGS.banos)) && linked.has(byPath.get(SERVICE_SLUGS.peluqueria))) {
      linked.add(byPath.get(COMBINED_GROOMING_SLUG));
    }

    this.servicesList.querySelectorAll("[data-catalog-extra]").forEach((item) => item.remove());
    const hasDaycare = published.some(({ slug, title }) =>
      slug === "guarderia-canina" && typeof title === "string" && title.trim(),
    );
    const extraServices = published.filter(({ slug, title }) =>
      slug !== "guarderia-canina" && !linked.has(slug) && typeof title === "string" && title.trim(),
    );
    const accessories = hasDaycare ? ServicesView.accessoriesCard() : "";
    this.servicesList.insertAdjacentHTML("beforeend", ServicesView.extraCards(extraServices) + accessories);
  }

  renderError() {
    mount(this.servicesList, '<li class="state-msg">No pudimos cargar los servicios. Escríbenos por WhatsApp y te ayudamos.</li>');
    this.servicesList.setAttribute("aria-busy", "false");
  }
}
