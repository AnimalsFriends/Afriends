# Plan de trabajo: catálogo y fichas individuales de servicios

**Fecha:** 2026-12-16  
**Base:** auditoría del catálogo y verificación de producción del 2026-12-16  
**Estado:** propuesta; no se han aplicado cambios

## Resumen

Restablecer y validar el catálogo de servicios en producción, que durante la auditoría devolvió HTTP 503 en `/servicios/`, el sitemap y las seis rutas de ficha probadas. Después, asegurar que solo las fichas publicadas aparezcan en el catálogo, que cada servicio tenga una ruta y contenido adecuados y que enlaces, imágenes, SEO y cotizador funcionen de extremo a extremo.

La migración define seis fichas iniciales como borradores. El estado actual de publicación y los registros remotos siguen sin verificarse porque los proyectos Supabase disponibles aparecen inactivos. El primer paso es identificar la dependencia de producción y la causa del 503 sin modificar datos.

## Requisitos derivados de la auditoría

- **REQ-001:** El catálogo y las tarjetas de la portada muestran enlaces a las fichas que realmente están publicadas, sin enlazar borradores.
- **REQ-002:** Cada ficha publicada tiene un slug único, URL canónica estable y navegación de regreso al catálogo; los slugs anteriores redirigen al slug vigente.
- **REQ-003:** Cada ficha presenta título, descripción, características/beneficios, qué incluye, cómo solicitar, condiciones, preguntas frecuentes disponibles, contacto por WhatsApp y navegación al catálogo.
- **REQ-004:** Cada ficha tiene título SEO, descripción y canonical propios.
- **REQ-005:** Las consultas públicas usan exclusivamente datos publicados; los errores de la integración no dejan el catálogo en un estado engañoso ni ocultan la causa operativa.
- **REQ-006:** Las imágenes publicadas y sus alternativas cargan correctamente, tienen texto alternativo y disponen de fallback válido.
- **REQ-007:** El sitemap incluye el catálogo y las fichas publicadas, y excluye borradores y fichas retiradas.
- **REQ-008:** El cotizador asocia correctamente el servicio y el enlace de WhatsApp conserva el nombre/contexto del servicio.
- **REQ-009:** Las rutas, imágenes y navegación se validan en producción en escritorio y móvil después de corregir la causa del 503.

## Contexto técnico

- **Aplicación:** HTML y JavaScript modular; Cloudflare Worker sirve las rutas dinámicas del catálogo.
- **Persistencia:** Supabase REST y vista pública `catalogo_publicado`; el estado remoto no se pudo consultar durante la auditoría.
- **Archivos principales:** `functions/api/catalog.js`, `src/services/catalogView.js`, `src/controllers/HomeController.js`, `src/views/ServicesView.js`, `src/catalogQuote.js` y la migración `supabase/migrations/20261128142741_catalogo_servicios.sql`.
- **Pruebas existentes:** `tests/catalog.integration.test.mjs` y `tests/pricingViews.test.mjs`.
- **Restricciones:** no ejecutar SQL/migraciones, modificar registros, cambiar RLS, activar proyectos Supabase, alterar configuración de Cloudflare ni desplegar sin autorización explícita. No registrar secretos en el plan, logs o pruebas.

## Revisión de principios

No se encontró una constitución ni una especificación formal con identificadores de requisitos en el repositorio. Este plan deriva los requisitos del encargo de auditoría y de los hallazgos observados. No propone cambios de esquema como opción predeterminada. Cualquier decisión que requiera modificar datos o infraestructura queda sujeta a aprobación independiente.

## Guías aplicables

No se encontró una guía de migración o transformación aplicable al mantenimiento JavaScript/Cloudflare/Supabase de este trabajo.

## Fases y tareas

### Fase 1: diagnóstico y desbloqueo de producción

#### Paso 1.1: Identificar la causa del HTTP 503

- **Requisitos:** REQ-005, REQ-009
- **Descripción:** identificar, mediante inspección de solo lectura y sin exponer secretos, qué proyecto y credenciales usa el Worker publicado; revisar el estado de la vista `catalogo_publicado`, errores de runtime y la dependencia de lectura de imágenes. Confirmar si el problema es disponibilidad, configuración, permisos o respuesta inesperada. No asumir que los proyectos Supabase inactivos listados son los usados por producción.
- **Salida:** causa confirmada o bloqueo documentado, más inventario de qué entorno y rutas se verificaron.

- [ ] T001 [Plan:1.1] Identificar el proyecto Supabase asociado al Worker y documentar la causa del 503 mediante configuración/logs de solo lectura, sin revelar secretos ni cambiar estado de servicios.

#### Paso 1.2: Hacer diagnosticables los errores de integración

- **Requisitos:** REQ-005
- **Descripción:** si el diagnóstico confirma que faltan señales operativas, actualizar el manejo de errores en `functions/api/catalog.js` y `src/controllers/HomeController.js` para registrar/mostrar información segura y suficiente, sin incluir tokens, contraseñas ni datos personales. Conservar respuestas HTTP y fallos explícitos; evitar capturas silenciosas.

- [ ] T002 [Plan:1.2] Agregar diagnóstico seguro de fallos de lectura en `functions/api/catalog.js` y `src/controllers/HomeController.js`, con pruebas que confirmen que no se filtran credenciales.

#### Paso 1.3: Restaurar la lectura pública

- **Requisitos:** REQ-005, REQ-009
- **Descripción:** corregir la causa confirmada en el componente propietario de la configuración o integración. Cualquier activación de proyecto, cambio de secretos/configuración de Cloudflare o despliegue requiere autorización explícita antes de ejecutarse. No publicar fichas ni modificar datos como sustituto de corregir la disponibilidad.

- [ ] T003 [Plan:1.3] Corregir la causa confirmada de 503 en `functions/api/catalog.js` o en la configuración del Worker solo después de autorización; no cambiar datos, secretos, estado de Supabase ni desplegar sin aprobación.

### Fase 2: catálogo y experiencia de ficha

#### Paso 2.1: Alinear tarjetas y rutas con fichas publicadas

- **Requisitos:** REQ-001, REQ-002
- **Descripción:** verificar `src/controllers/HomeController.js`, `src/views/ServicesView.js` y `src/services/catalogView.js`. Mantener la regla de mostrar solo fichas publicadas, corregir el caso en que la ficha combinada de baño y peluquería pueda quedar excluida de las tarjetas sin tener una tarjeta que enlace a ella, y probar slugs actuales y alias.

- [ ] T004 [Plan:2.1] Corregir el enlace de fichas publicadas y el caso de la ficha combinada en `src/controllers/HomeController.js`; agregar cobertura en `tests/pricingViews.test.mjs`.

#### Paso 2.2: Completar contenido y metadatos de las fichas

- **Requisitos:** REQ-003, REQ-004
- **Descripción:** inventariar el contenido real de cada ficha publicada y solicitar al responsable editorial los datos ausentes; no inventar beneficios, condiciones ni respuestas. Cubrir características y beneficios en la descripción/listas existentes si resultan suficientes. Si se necesita un campo o sección editorial nueva, detenerse y solicitar aprobación antes de proponer cambios de esquema. Verificar títulos, descripciones y canonical por slug en `src/services/catalogView.js`.

- [ ] T005 [Plan:2.2] Comparar las seis fichas con REQ-003 en `supabase/migrations/20261128142741_catalogo_servicios.sql` y el estado editorial real; registrar campos ausentes y solicitar contenido aprobado sin modificar registros.
- [ ] T006 [Plan:2.2] Completar/verificar la presentación y los metadatos de las fichas en `src/services/catalogView.js`; mantener el esquema actual salvo aprobación explícita para ampliarlo.

#### Paso 2.3: Verificar imágenes y fallbacks

- **Requisitos:** REQ-003, REQ-006
- **Descripción:** comprobar que cada imagen publicada y cada fallback correspondan al servicio, respondan con tipo JPEG y tengan texto alternativo útil. Corregir el fallback visual de tarjetas genéricas en `src/views/ServicesView.js` y la expectativa discordante de `tests/pricingViews.test.mjs`.

- [ ] T007 [Plan:2.3] Corregir el fallback visual de tarjetas genéricas en `src/views/ServicesView.js` y alinear la prueba de imagen en `tests/pricingViews.test.mjs`; verificar `alt` y respuestas de imagen.

#### Paso 2.4: Verificar sitemap, cotizador y WhatsApp

- **Requisitos:** REQ-007, REQ-008
- **Descripción:** validar que `functions/api/catalog.js` agregue al sitemap solo los slugs publicados y que el cotizador de `src/catalogQuote.js` y el enlace de WhatsApp de `src/services/catalogView.js` correspondan al servicio actual.

- [ ] T008 [Plan:2.4] Verificar y corregir el filtrado de fichas publicadas en el sitemap de `functions/api/catalog.js`, el servicio elegido en `src/catalogQuote.js` y el contexto de WhatsApp en `src/services/catalogView.js`.

### Fase 3: regresión y aceptación

#### Paso 3.1: Validar el recorrido completo

- **Requisitos:** REQ-001 a REQ-009
- **Descripción:** ampliar/ejecutar pruebas locales en `tests/catalog.integration.test.mjs` y `tests/pricingViews.test.mjs`; después de una publicación autorizada, recorrer en solo lectura el catálogo y cada ficha en escritorio y móvil, verificar enlaces, redirecciones, SEO, imágenes, cotizador, WhatsApp y sitemap.

- [ ] T009 [Plan:3.1] Añadir/ejecutar regresiones en `tests/catalog.integration.test.mjs` y `tests/pricingViews.test.mjs` para errores 503, publicación, alias, sitemap, contenido, imágenes, cotizador y WhatsApp.
- [ ] T010 [Plan:3.1] Tras autorización de despliegue, comprobar en producción `/servicios/` y cada ficha publicada en escritorio y móvil; guardar evidencia de estados HTTP, enlaces, metadatos, imágenes y navegación.

## Criterios de aceptación

1. `/servicios/` responde 200 y lista únicamente fichas publicadas, con enlace individual válido por ficha.
2. Cada URL canónica publicada responde 200; los alias históricos redirigen a ella y los slugs no publicados/retirados no se presentan como fichas activas.
3. Las seis fichas iniciales se contabilizan por separado como borrador, publicada o retirada a partir del estado real de Supabase; no se infiere publicación desde la migración.
4. Cada ficha tiene contenido editorial aprobado, imagen cargable con `alt`, título SEO, descripción y canonical únicos.
5. Sitemap contiene el catálogo y exactamente las fichas publicadas; no contiene borradores ni fichas retiradas.
6. El cotizador representa el servicio correcto y WhatsApp abre una consulta con su nombre.
7. El recorrido funciona en viewport de escritorio y móvil sin enlaces rotos ni desbordamiento horizontal en el catálogo.
8. Las pruebas dirigidas pasan; si el conjunto completo falla por una causa ajena al cambio, se documenta sin ocultarla.

## Estructura afectada

```text
functions/api/catalog.js
src/services/catalogView.js
src/controllers/HomeController.js
src/views/ServicesView.js
src/catalogQuote.js
tests/catalog.integration.test.mjs
tests/pricingViews.test.mjs
supabase/migrations/20261128142741_catalogo_servicios.sql (solo referencia; no modificar sin aprobación)
```

## Orden y dependencias

- El paso 1.1 precede a cualquier corrección de conectividad del paso 1.3.
- El paso 1.2 puede prepararse en paralelo con la recopilación editorial, pero no sustituye el diagnóstico.
- Los pasos de la fase 2 se ejecutan después de restablecer las consultas públicas y confirmar el estado real de publicación.
- La fase 3 depende de que las correcciones estén integradas; la verificación en producción depende además de autorización para desplegar.
- **Fuera de alcance de esta autorización:** publicar/retirar fichas, cambiar registros, ejecutar migraciones, cambiar RLS, activar Supabase y desplegar.

## Requirement Mapping

| REQ ID | Descripción | Plan Items | Evidencia de implementación |
|---|---|---|---|
| REQ-001 | Catálogo y portada enlazan fichas publicadas | 2.1, 3.1 | `src/controllers/HomeController.js`, `src/views/ServicesView.js`, pruebas de vistas |
| REQ-002 | URL única, canonical y alias válidos | 2.1, 3.1 | `src/services/catalogView.js`, `functions/api/catalog.js`, pruebas de integración |
| REQ-003 | Ficha con contenido, contacto y navegación | 2.2, 2.3, 3.1 | `src/services/catalogView.js`, contenido editorial aprobado |
| REQ-004 | SEO propio por ficha | 2.2, 3.1 | `src/services/catalogView.js`, pruebas de HTML servido |
| REQ-005 | Lectura solo de publicados y errores observables | 1.1, 1.2, 1.3, 3.1 | `functions/api/catalog.js`, `src/controllers/HomeController.js`, observación runtime |
| REQ-006 | Imágenes y alternativas válidas | 2.3, 3.1 | `src/services/catalogView.js`, `src/views/ServicesView.js`, pruebas de medios |
| REQ-007 | Sitemap con rutas publicadas | 2.4, 3.1 | `functions/api/catalog.js`, prueba del sitemap |
| REQ-008 | Cotizador y WhatsApp por servicio | 2.4, 3.1 | `src/catalogQuote.js`, `src/services/catalogView.js`, pruebas de integración |
| REQ-009 | Validación de producción móvil/escritorio | 1.1, 1.3, 3.1 | Evidencia HTTP y recorrido de navegador en ambos viewports |
