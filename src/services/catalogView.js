import { esc } from "../utils/dom.js";
import { whatsappUrl } from "../utils/whatsapp.js";

const business = "Animal’s Friends";
export const catalogPath = "/servicios/";
export const servicePath = (slug) => `${catalogPath}${slug}/`;
export const imagePath = (id) => `/media/servicios/${id}/imagen.jpg`;

const image = (item) => item.image_revision
  ? `<img class="catalog-image" src="${esc(imagePath(item.id))}" alt="${esc(item.image_alt)}" width="800" height="600">`
  : "";

export function serviceContent(item, previewImage) {
  const { title, description, includes, conditions, faq } = item.content;
  const list = (items) => items.map((value) => `<li>${esc(value)}</li>`).join("");
  const whatsapp = whatsappUrl("573123044174", `Hola, quisiera información sobre ${title}.`);
  return `<article>
    <h1>${esc(title)}</h1>
    <p>${esc(description)}</p>
    ${previewImage ?? image(item)}
    ${includes.length ? `<section><h2>Qué incluye</h2><ul>${list(includes)}</ul></section>` : ""}
    <section><h2>Cómo solicitarlo</h2>
      <p>${esc(item.content.request)}</p>
      <a class="btn btn--primary" href="${esc(whatsapp)}">Consultar por WhatsApp</a>
    </section>
    ${conditions.length ? `<section><h2>Condiciones</h2><ul>${list(conditions)}</ul></section>` : ""}
    ${faq.length ? `<section><h2>Preguntas frecuentes</h2>${faq.map(({ question, answer }) => `<details><summary>${esc(question)}</summary><p>${esc(answer)}</p></details>`).join("")}</section>` : ""}
  </article>`;
}

function catalogQuote(item, isEditorPreview) {
  const paths = [item.slug, ...(item.paths ?? [])].join(" ");
  return `<section id="cotizador" class="section" aria-labelledby="cotizador-titulo">
    <div class="section-head">
      <span class="eyebrow">Cotizador</span>
      <h2 id="cotizador-titulo">Arma tu pedido</h2>
      <p>Elige los servicios, mira el total estimado y resérvalos por WhatsApp. Te confirmamos disponibilidad y precio final.</p>
    </div>
    ${isEditorPreview ? '<p class="state-msg">El cotizador se habilita en la ficha publicada.</p>' : `
    <div id="quote-root" class="quote-root is-loading" aria-busy="true"
      data-service-paths="${esc(paths)}" data-service-title="${esc(item.content.title)}">
      <p class="state-msg">Cargando cotizador…</p>
    </div>
    <noscript><p class="state-msg">Activa JavaScript para usar el cotizador, o escríbenos por WhatsApp.</p></noscript>`}
  </section>`;
}

export function renderCatalog(origin, items, item, previewImage) {
  const isEditorPreview = previewImage !== undefined;
  const heading = item?.content.title ?? "Servicios para mascotas en Chía";
  const description = item?.content.description ?? "Consulta los servicios de Animal’s Friends en Chía, Cundinamarca.";
  const title = `${heading} | ${business}`;
  const canonical = new URL(item ? servicePath(item.slug) : catalogPath, origin).href;
  const media = item?.image_revision ? new URL(imagePath(item.id), origin).href : "";
  const crumbs = item
    ? `<a href="${catalogPath}">Servicios</a><span aria-current="page">${esc(heading)}</span>`
    : '<span aria-current="page">Servicios</span>';
  const content = item ? serviceContent(item, previewImage) : `<h1>${esc(heading)}</h1><p>${esc(description)}</p>
    <div class="catalog-grid">${items.map((entry) => `<article class="catalog-card">
      ${image(entry)}
      <h2><a href="${esc(servicePath(entry.slug))}">${esc(entry.content.title)}</a></h2>
      <p>${esc(entry.content.description)}</p>
    </article>`).join("")}</div>`;
  return `<!doctype html>
<html lang="es-CO"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}">
<meta name="twitter:card" content="${media ? "summary_large_image" : "summary"}">
${media ? `<meta property="og:image" content="${esc(media)}"><meta property="og:image:alt" content="${esc(item.image_alt)}">` : ""}
<link rel="icon" href="/favicon.ico">
<link rel="stylesheet" href="/assets/css/tokens.css"><link rel="stylesheet" href="/assets/css/base.css">
<link rel="stylesheet" href="/assets/css/layout.css"><link rel="stylesheet" href="/assets/css/components.css">
<link rel="stylesheet" href="/assets/css/catalog.css">
</head><body>
<header class="site-header"><div class="container site-header__bar">
<a href="/" class="site-header__logo"><img src="/assets/img/logo-horizontal.webp" width="264" height="95" alt="${business}"></a>
<a href="${item ? "#cotizador" : "/#cotizador"}">Cotizador</a>
</div></header>
<main class="container catalog-main"><nav class="catalog-crumbs" aria-label="Ruta de navegación"><a href="/">Inicio</a>${crumbs}</nav>${content}${item ? catalogQuote(item, isEditorPreview) : ""}</main>
<footer class="container catalog-footer"><strong>${business}</strong><address>Calle 1 Sur #5-47, Chía, Cundinamarca<br><a href="tel:+573123044174">312 304 4174</a></address></footer>
${item && !isEditorPreview ? '<script type="module" src="/src/catalogQuote.js"></script>' : ""}
</body></html>`;
}
