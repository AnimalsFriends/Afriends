import { imagePath, renderCatalog, servicePath } from "../../services/catalogView.js";
import { esc, slug } from "../../utils/dom.js";
import { authed, rest } from "../services/adminApi.js";

const blank = () => ({ id: crypto.randomUUID(), borrador_version: 0, borrador: {} });
const imageData = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
  reader.readAsDataURL(file);
});
const lines = (text) => text.split("\n").map((line) => line.trim()).filter(Boolean);
const input = (label, name, value, max) =>
  `<label>${label}<input name="${name}" value="${esc(value)}" maxlength="${max}"></label>`;
const area = (label, name, value, max) =>
  `<label>${label}<textarea name="${name}" maxlength="${max}" rows="3">${esc(value)}</textarea></label>`;

async function api(path, payload) {
  const response = await authed(rest(path), {
    method: payload ? "POST" : "GET",
    headers: { "Content-Type": "application/json" },
    body: payload ? JSON.stringify(payload) : undefined,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "No se pudo acceder a las fichas públicas.");
  return data;
}

export function mountPublicCatalog(root, categories) {
  const options = () => categories().flatMap((category) => category.servicios.map((option) => ({ category, option })));
  let entries = [];
  let current;
  const status = root.querySelector("[role=status]");
  const editor = root.querySelector("[data-catalog-editor]");

  function show(row) {
    if (!row) throw new Error("No se encontró la ficha.");
    current = row;
    const draft = row.borrador;
    editor.innerHTML = `<form class="catalog-admin-form">
      ${row.borrador_version === 0 ? `<label>Reutilizar una opción<select name="opcion"><option value="">Ficha independiente</option>
        ${options().filter(({ option }) => !entries.some((entry) => entry.opcion_id === option.id)).map(({ option }) =>
          `<option value="${esc(option.id)}">${esc(option.nombre)}</option>`).join("")}</select></label>` : ""}
      ${input("Título", "title", draft.title, 140)}
      ${input("Slug de la ficha", "slug", row.slug_borrador, 100)}
      ${area("Descripción", "description", draft.description, 320)}
      ${area("Qué incluye (un elemento por línea)", "includes", draft.includes?.join("\n"), 4000)}
      ${area("Cómo solicitarlo", "request", draft.request, 1500)}
      ${area("Condiciones (una por línea)", "conditions", draft.conditions?.join("\n"), 4000)}
      ${area("Preguntas frecuentes (pregunta y respuesta en líneas consecutivas)", "faq",
        draft.faq?.map(({ question, answer }) => `${question}\n${answer}`).join("\n"), 5000)}
      <label>Imagen JPEG<input name="imagen" type="file" accept="image/jpeg"></label>
      ${input("Texto alternativo de la imagen", "image_alt", draft.image_alt, 200)}
      <div class="catalog-admin-actions">
        <button class="adm-btn" type="button" data-catalog="preview">Previsualizar</button>
        <button class="adm-btn adm-btn--primary" type="button" data-catalog="guardar">Guardar borrador</button>
        ${row.borrador_version ? '<button class="adm-btn" type="button" data-catalog="publicar">Publicar borrador guardado</button>' : ""}
        ${row.publicado_id ? '<button class="adm-btn" type="button" data-catalog="retirar">Retirar</button>' : ""}
      </div>
      ${row.publicada ? `<div class="catalog-admin-actions">
        <button class="adm-btn" type="button" data-catalog="copy" data-path="${esc(servicePath(row.publicada.slug))}">Copiar enlace de ficha</button>
        ${row.publicada.imagen ? `<button class="adm-btn" type="button" data-catalog="copy" data-path="${esc(imagePath(row.id))}">Copiar enlace de imagen</button>` : ""}
      </div>` : ""}
      </form><div data-catalog-preview hidden></div>`;
  }

  async function refresh(id) {
    entries = await api("catalogo_fichas?select=*,publicada:catalogo_revisiones!catalogo_fichas_id_publicado_id_fkey(slug,imagen)&order=slug_borrador");
    root.querySelector("[data-catalog-list]").innerHTML = entries.map((row) =>
      `<button class="adm-btn" type="button" data-catalog="edit" data-id="${esc(row.id)}">${esc(row.borrador.title || row.slug_borrador)} · ${row.publicado_id ? "Publicada" : "Sin publicar"}</button>`).join("");
    if (id) show(entries.find((row) => row.id === id));
  }

  function formContent(form) {
    const pairs = lines(form.get("faq"));
    if (pairs.length % 2) throw new Error("Escribe una respuesta para cada pregunta.");
    return {
      title: form.get("title").trim(), description: form.get("description").trim(),
      request: form.get("request").trim(), includes: lines(form.get("includes")),
      conditions: lines(form.get("conditions")), image_alt: form.get("image_alt").trim(),
      faq: pairs.filter((_, index) => index % 2 === 0)
        .map((question, index) => ({ question, answer: pairs[index * 2 + 1] })),
    };
  }

  root.addEventListener("change", (event) => {
    if (event.target.name !== "opcion") return;
    const source = options().find(({ option }) => option.id === event.target.value);
    if (!source) return;
    const form = event.target.form.elements;
    form.title.value = source.option.nombreMensaje || source.option.nombre;
    form.description.value = source.category.tarjeta.descripcion || "";
    form.includes.value = (source.category.tarjeta.puntos ?? [])
      .map((point) => typeof point === "string" ? point : point.texto).join("\n");
    form.slug.value = source.option.id === "colegio-ruta" ? "colegio-canino-con-ruta" : slug(form.title.value);
    if (source.option.id === "colegio-ruta") {
      form.title.value = "Colegio canino con ruta";
      form.request.value = "Escríbenos para consultar la cobertura de la ruta y los días disponibles.";
    }
  });

  root.addEventListener("submit", (event) => event.preventDefault());
  root.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-catalog]");
    if (!button || root.inert) return;
    const action = button.dataset.catalog;
    status.textContent = "";
    root.inert = true;
    try {
      if (action === "new") show(blank());
      else if (action === "edit") show(entries.find(({ id }) => id === button.dataset.id));
      else if (action === "copy") {
        await navigator.clipboard.writeText(new URL(button.dataset.path, location.origin).href);
        status.textContent = "Enlace copiado.";
      } else if (action === "preview") {
        const form = new FormData(editor.querySelector("form"));
        const file = form.get("imagen");
        let previewUrl;
        if (file?.size) {
          if (file.type !== "image/jpeg" || file.size > 5 * 1024 * 1024) {
            throw new Error("Selecciona una imagen JPEG de hasta 5 MB.");
          }
          previewUrl = await imageData(file);
        } else if (current.imagen_borrador) {
          const response = await authed(`/api/catalogo/imagen?id=${current.id}&revision=${current.imagen_borrador}`);
          if (!response.ok) throw new Error("No se pudo cargar la imagen del borrador.");
          previewUrl = await imageData(await response.blob());
        }
        const preview = editor.querySelector("[data-catalog-preview]");
        preview.hidden = false;
        preview.innerHTML = `<label>Tamaño de vista previa<select><option value="390">Móvil</option><option value="1280">Escritorio</option></select></label>
          <div class="catalog-preview-scroll"><iframe sandbox="" title="Vista previa de la ficha"></iframe></div>`;
        const frame = preview.querySelector("iframe");
        const viewport = preview.querySelector("select");
        viewport.onchange = () => { frame.width = viewport.value; };
        viewport.onchange();
        const previewImage = previewUrl
          ? `<img class="catalog-image" src="${esc(previewUrl)}" alt="${esc(form.get("image_alt"))}">`
          : "";
        frame.srcdoc = renderCatalog(location.origin, [], {
          id: current.id, slug: slug(form.get("slug") || form.get("title")) || "borrador",
          content: formContent(form),
        }, previewImage);
      } else {
        const payload = { ficha: current.id, version: current.borrador_version, accion: action };
        if (action === "guardar") {
          const form = new FormData(editor.querySelector("form"));
          const datos = formContent(form);
          const ruta = form.get("slug").trim() || slug(datos.title);
          if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(ruta) || ruta.length > 100) throw new Error("Escribe un slug válido.");
          const opcion = form.get("opcion") || null;
          let imagen = current.imagen_borrador || null;
          const file = form.get("imagen");
          if (file?.size) {
            const response = await authed(`/api/catalogo/imagen?id=${current.id}`, {
              method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: file,
            });
            if (!response.ok) throw new Error(await response.text());
            imagen = (await response.json()).revision;
          }
          const operational = { colegio: "colegio", hotel: "hotel", banos: "bano", peluqueria: "peluqueria" };
          const category = options().find(({ option }) => option.id === opcion)?.category.id;
          Object.assign(payload, { ruta, datos, imagen, opcion, servicio: operational[category] || null });
        }
        await api("rpc/catalogo_editar", payload);
        await refresh(current.id);
        status.textContent = { guardar: "Borrador guardado.", publicar: "Ficha publicada.", retirar: "Ficha retirada." }[action];
      }
    } catch (error) {
      status.textContent = error.message;
    } finally {
      root.inert = false;
    }
  });
  refresh().catch(() => { status.textContent = "No se pudieron cargar las fichas públicas."; });
}
