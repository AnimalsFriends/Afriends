import { QuoteController } from "./controllers/QuoteController.js";
import { SiteConfigModel } from "./models/SiteConfigModel.js";
import { PRICE_TYPE } from "./shared/pricing.js";

const categoryOptions = {
  "guarderia-canina": ["guarderia"],
  "colegio-canino-con-ruta": ["colegio"],
  "hotel-canino": ["hotel"],
  "bano-canino": ["banos"],
  "peluqueria-canina": ["peluqueria"],
  "bano-y-peluqueria-canina": ["banos-peluqueria"],
  "adiestramiento-canino": ["adiestramiento", "entrenamiento"],
  "atencion-veterinaria": ["veterinaria"],
};

export function catalogQuoteState(state, paths, title) {
  const candidates = [...new Set(paths.flatMap((path) => categoryOptions[path] ?? []))];
  const matched = candidates.map((id) => state.categorias.find((category) => category.id === id)).filter(Boolean);

  if (matched.length) return { ...state, categorias: matched, assetBase: "/" };

  const id = candidates[0] || "ficha-" + paths[0];
  const category = {
    id,
    tipo: "normal",
    pestana: title,
    tituloPanel: title,
    servicios: [{ id, nombre: title, tipoPrecio: PRICE_TYPE.QUOTE, precio: null }],
  };
  return { ...state, categorias: [category], assetBase: "/" };
}

const root = globalThis.document?.getElementById("quote-root");
if (root) {
  const state = await SiteConfigModel.load();
  const { servicePaths, serviceTitle } = root.dataset;
  const quoteState = catalogQuoteState(state, servicePaths.split(" "), serviceTitle);
  new QuoteController({ root, state: quoteState }).init();
}
