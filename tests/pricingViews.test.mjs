import test from "node:test";
import assert from "node:assert/strict";
import { ServicesView } from "../src/views/ServicesView.js";
import { AdminViews } from "../src/admin/views/adminViews.js";
import { HomeController } from "../src/controllers/HomeController.js";
import { SiteConfigModel } from "../src/models/SiteConfigModel.js";
import { db } from "../src/services/supabase.js";

const category = (tipoPrecio, precio) => ({
  id: "servicio",
  tarjeta: { titulo: "Servicio", icono: "🐾", descripcion: "", puntos: [] },
  servicios: [{ id: "opcion", nombre: "Opción", activo: true, tipoPrecio, precio }]
});

test("tarjetas públicas no presentan un precio desconocido como cero", () => {
  const unknown = ServicesView.cards([category("sin_definir", null)], "COP");
  const quote = ServicesView.cards([category("cotizar", null)], "COP");
  const free = ServicesView.cards([category("gratis", 0)], "COP");
  const mixedCategory = category("fijo", 12000);
  mixedCategory.servicios.push({ id: "quote", nombre: "Cotizar", activo: true, tipoPrecio: "cotizar", precio: null });
  const mixed = ServicesView.cards([mixedCategory], "COP");

  assert.match(unknown, /Precio por confirmar/);
  assert.doesNotMatch(unknown, /\$0 COP/);
  assert.doesNotMatch(quote, /<strong>Por cotizar<\/strong>/);
  assert.match(quote, /Cotizar servicio/);
  assert.match(free, /Gratis/);
  assert.match(mixed, /Desde \$12\.000 COP/);
  assert.match(mixed, /Algunas opciones son por cotizar/);
  assert.match(unknown, /Imagen ilustrativa pendiente/);
  assert.match(unknown, /Cotizar servicio/);
});

test("las cuatro categorías de servicio usan las fotografías ilustrativas proporcionadas", () => {
  const cases = [
    ["banos", "assets/img/services/banos.avif", "Perro durante su rutina de baño"],
    ["colegio", "assets/img/services/colegio-canina.avif", "Perros participando en actividades del colegio canino"],
    ["hotel", "assets/img/services/hotel-canino.avif", "Perro descansando en el hotel canino"],
    ["peluqueria", "assets/img/services/peluqueria-canina.avif", "Perro después de su sesión de peluquería"]
  ];
  for (const [id, src, alt] of cases) {
    const html = ServicesView.cards([{ ...category("cotizar", null), id }], "COP");
    assert.ok(html.includes(`src="${src}"`));
    assert.ok(html.includes(`alt="${alt}"`));
  }
});

test("el panel permite clasificar el precio y solo solicita monto para precio fijo", () => {
  const unknown = AdminViews.service({}, 0, { id: "x", nombre: "Servicio", activo: true, tipoPrecio: "sin_definir", precio: null }, 0);
  const fixed = AdminViews.service({}, 0, { id: "x", nombre: "Servicio", activo: true, tipoPrecio: "fijo", precio: 12000 }, 0);

  assert.match(unknown, /value="sin_definir" selected/);
  assert.match(unknown, /value="cotizar"/);
  assert.match(unknown, /value="gratis"/);
  assert.doesNotMatch(unknown, /class="adm-price"/);
  assert.match(fixed, /class="adm-price"/);
});

test("la portada enlaza solo fichas publicadas y conserva la ruta actual tras un cambio de slug", async (t) => {
  const makeCard = (category) => {
    const links = [];
    const actions = { querySelector: () => links[0], append: (link) => links.push(link) };
    return {
      links, dataset: { category },
      querySelector: (selector) => selector === ".card__actions" ? actions : { textContent: category },
      ownerDocument: { createElement: () => ({ dataset: {}, setAttribute() {} }) },
    };
  };
  const cards = ["colegio", "bano", "banos", "peluqueria", "hotel"].map(makeCard);
  let additionalCards;
  const home = new HomeController({ servicesList: {
    querySelectorAll: (selector) => selector === "[data-category]" ? cards : [],
    insertAdjacentHTML: (_, html) => { additionalCards = html; },
  } });
  const catalog = t.mock.method(db, "select", async () => [
    { slug: "colegio-con-transporte", paths: ["colegio-canino-con-ruta"] },
    { slug: "bano-y-peluqueria-canina", paths: [], title: "Baño y peluquería canina" },
    { slug: "//otro-sitio", paths: ["hotel-canino"] },
    { slug: "guarderia-canina", paths: [], title: "Guardería canina",
      id: "11111111-2222-4333-8444-555555555555", image_revision: "rev-1",
      image_alt: "Perros atendidos en la guardería", description: "Cuidado diurno", },
    { slug: "bano-canino", paths: [], title: "Baño canino" },
    { slug: "bano-y-peluqueria-canina", paths: [], title: "Baño y peluquería canina" },
    { slug: "peluqueria-canina", paths: [], title: "Peluquería canina" },
    { slug: "adiestramiento-canino", paths: [], title: "Adiestramiento canino" },
    { slug: "atencion-veterinaria", paths: [], title: "Atención veterinaria" },
  ]);

  await home.linkPublishedServices();
  await home.linkPublishedServices();
  assert.deepEqual(cards.map((card) => card.links.map((link) => link.href)), [
    ["/servicios/colegio-con-transporte/"], [], ["/servicios/bano-canino/"],
    ["/servicios/peluqueria-canina/"], [],
  ]);
  assert.deepEqual(catalog.mock.calls[0].arguments, ["catalogo_publicado", "select=id,slug,paths,image_revision,image_alt,title:content->>title,description:content->>description"]);
  for (const slug of ["adiestramiento-canino", "atencion-veterinaria"]) {
    assert.ok(additionalCards.includes(`href="/servicios/${slug}/"`));
  }
  assert.doesNotMatch(additionalCards, /Cuidado diurno/);
  assert.ok(additionalCards.includes('src="/assets/img/services/adiestramiento-canino.avif"'));
  assert.ok(additionalCards.includes('src="/assets/img/services/accesorios.avif"'));
  assert.ok(additionalCards.includes("Accesorios para mascotas"));
  assert.ok(additionalCards.includes("data-goto-category=\"accesorios\""));
  assert.ok(additionalCards.includes("Cotizar accesorios"));
  assert.doesNotMatch(additionalCards, /guarderia-canina/);
  assert.doesNotMatch(additionalCards, /colegio|otro-sitio|bano-y-peluqueria-canina/);
  const quoteState = await home.quoteState(SiteConfigModel.fromDefaults());
  const quoteIds = quoteState.categorias.map(({ id }) => id);
  assert.deepEqual(quoteIds, [
    "banos", "colegio", "hotel", "peluqueria", "guarderia",
    "banos-peluqueria", "adiestramiento", "veterinaria", "accesorios",
  ]);
  assert.equal(new Set(quoteIds).size, quoteIds.length);
  catalog.mock.mockImplementation(async () => { throw new Error("Sin conexión"); });
  await assert.doesNotReject(home.linkPublishedServices());
  assert.match(ServicesView.cards([category("fijo", 10000)], "COP"), /href="#cotizador" data-goto-category="servicio"/);
});
