/**
 * VISTA: sección "Nuestros servicios".
 *
 * Solo transforma datos en HTML (funciones puras). No hace fetch ni escucha eventos.
 * Todo texto dinámico pasa por esc() para evitar inyección de HTML.
 */
import { esc } from "../utils/dom.js";
import { formatMoney } from "../utils/format.js";
import { SiteConfigModel } from "../models/SiteConfigModel.js";
import { fallbackCatalogPhoto, imagePath, servicePath } from "../services/catalogView.js";
import { PRICE_TYPE } from "../shared/pricing.js";
import { whatsappUrl } from "../utils/whatsapp.js";

const IMAGE_TONES = { banos: "bath", colegio: "school", hotel: "hotel", peluqueria: "groom" };
const SERVICE_IMAGES = {
  banos: { src: "assets/img/services/banos.avif", alt: "Perro durante su rutina de baño" },
  colegio: { src: "assets/img/services/colegio-canina.avif", alt: "Perros participando en actividades del colegio canino" },
  hotel: { src: "assets/img/services/hotel-canino.avif", alt: "Perro descansando en el hotel canino" },
  peluqueria: { src: "assets/img/services/peluqueria-canina.avif", alt: "Perro después de su sesión de peluquería" },
  adiestramiento: { src: "assets/img/services/adiestramiento-canino.avif", alt: "Perro en una sesión de adiestramiento" },
  veterinaria: { src: "assets/img/services/veterinaria-canina.avif", alt: "Perro durante una revisión veterinaria" }
};

const renderBullet = (item) => {
  const text = typeof item === "string" ? item : item.texto;
  const highlight = typeof item === "object" && item.destacado ? ' class="is-highlight"' : "";
  return `<li${highlight}>${esc(text)}</li>`;
};

const renderCard = (cat, currency) => {
  const t = cat.tarjeta ?? {};
  const unit = cat.unidadPrecio ? ` ${esc(cat.unidadPrecio)}` : "";
  const minPrice = SiteConfigModel.minPrice(cat);
  const hasOtherServices = cat.servicios.some((service) => service.tipoPrecio !== PRICE_TYPE.FREE);
  const hasUnknownPrice = cat.servicios.some((service) => service.tipoPrecio === PRICE_TYPE.UNKNOWN);
  const hasQuotePrice = cat.servicios.some((service) => service.tipoPrecio === PRICE_TYPE.QUOTE);
  const priceLabel = minPrice === null
    ? (hasUnknownPrice ? "Precio por confirmar" : "")
    : minPrice === 0
      ? (hasOtherServices ? "Desde Gratis" : "Gratis")
      : `Desde ${formatMoney(minPrice, currency)}`;
  const priceNote = minPrice !== null && hasUnknownPrice && hasQuotePrice
    ? "Algunas opciones están por cotizar o confirmar."
    : minPrice !== null && hasUnknownPrice
      ? "Algunas opciones tienen precio por confirmar."
      : minPrice !== null && hasQuotePrice
        ? "Algunas opciones son por cotizar."
        : "";
  const image = SERVICE_IMAGES[cat.id];
  const imageSrc = t.image || image?.src;
  const imageAlt = t.alt || image?.alt || `Imagen ilustrativa de ${t.titulo ?? cat.id}`;
  const media = imageSrc
    ? `<img class="card__image" src="${esc(imageSrc)}" alt="${esc(imageAlt)}" width="1280" height="714" loading="lazy" decoding="async">`
    : `<div class="card__image card__image--placeholder card__image--${esc(IMAGE_TONES[cat.id] || "bath")}" role="img" aria-label="Imagen ilustrativa pendiente para ${esc(t.titulo ?? cat.id)}"><span>Imagen ilustrativa pendiente</span></div>`;
  return `
    <li>
      <article class="card" data-category="${esc(cat.id)}">
        ${media}
        <h3 class="card__title">${esc(t.titulo ?? cat.id)}</h3>
        <p class="card__text">${esc(t.descripcion)}</p>
        <ul class="card__list">${(t.puntos ?? []).map(renderBullet).join("")}</ul>
        ${priceLabel ? `<p class="card__price"><strong>${esc(priceLabel)}</strong>${minPrice === null ? "" : unit}${priceNote ? ` <small>${esc(priceNote)}</small>` : ""}</p>` : ""}
        <a class="card__link" href="#cotizador" data-goto-category="${esc(cat.id)}" aria-label="Cotizar ${esc(t.titulo ?? cat.id)}">Cotizar servicio</a>
      </article>
    </li>`;
};

export const ServicesView = {
  accessoriesCard() {
    const contact = esc(whatsappUrl("573123044174", "Hola, quisiera consultar los accesorios disponibles para mi mascota."));
    return `
      <li data-catalog-extra data-service-accessories>
        <article class="card">
          <img class="service-card__image" src="/assets/img/services/accesorios.avif"
            alt="Accesorios para mascotas" width="1280" height="714" loading="lazy" decoding="async">
          <h3 class="card__title">Accesorios para mascotas</h3>
          <p class="card__text">Consulta por WhatsApp los accesorios disponibles para tu mascota.</p>
          <div class="card__actions">
            <a class="card__link" href="${contact}" aria-label="Consultar accesorios disponibles por WhatsApp">Consultar accesorios</a>
          </div>
        </article>
      </li>`;
  },

  extraCards(entries) {
    return entries.map((entry) => {
      const { id, slug, title, description, image_revision, image_alt } = entry;
      const fallback = fallbackCatalogPhoto(entry);
      const url = esc(servicePath(slug));
      const hasUploadedImage = Boolean(image_revision) && typeof id === "string" && /^[\da-f-]{36}$/i.test(id);
      const mediaSrc = hasUploadedImage ? imagePath(id) : fallback?.path;
      const mediaAlt = hasUploadedImage ? image_alt : fallback?.alt;
      const mediaWidth = hasUploadedImage ? 800 : fallback?.width;
      const mediaHeight = hasUploadedImage ? 600 : fallback?.height;
      const media = mediaSrc
        ? `<img class="service-card__image" src="${esc(mediaSrc)}" alt="${esc(mediaAlt)}"
            width="${mediaWidth}" height="${mediaHeight}" loading="lazy" decoding="async">`
        : "";
      return `
      <li data-catalog-extra>
        <article class="card">
          ${media}
          <h3 class="card__title">${esc(title)}</h3>
          ${description ? `<p class="card__text">${esc(description)}</p>` : ""}
          <div class="card__actions">
            <a class="card__link" href="${url}#cotizador" aria-label="Cotizar ${esc(title)}">Cotizar servicio</a>
            <a class="card__link" data-service-info href="${url}"
              aria-label="Más información sobre ${esc(title)}">Ver detalles del servicio</a>
          </div>
        </article>
      </li>`;
    }).join("");
  },

  cards(categorias, currency) {
    if (!categorias.length) {
      return '<li class="state-msg">Estamos actualizando nuestro catálogo. Escríbenos y te compartiremos las opciones disponibles.</li>';
    }
    return categorias.map((cat) => renderCard(cat, currency)).join("");
  }
};
