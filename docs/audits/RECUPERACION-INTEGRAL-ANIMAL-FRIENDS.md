# Auditoría y recuperación de Animal Friends

**Fecha:** 16 de diciembre de 2026  
**Rama de trabajo:** `recovery/restauracion-integral`  
**Commit de partida:** `79d650163e647d494f6556391d05719ff2ed6a03`  
**Estado:** recuperación publicada y verificada en producción el 17 de diciembre de 2026.

## Alcance y estado del repositorio

La rama `main` coincidía con `origin/main` al iniciar el trabajo. El commit de respaldo etiquetado `backup/main-pre-catalogo-servicios` es `9ce174345e925516c26d839065457507badc17d3`, ancestro de `main`; hay 21 commits entre ambos. El respaldo es un punto histórico de comparación, pero la información disponible no permite certificarlo como la última versión funcional.

Se conservaron dos referencias locales:

- `backup/main-before-recovery-2026-12-16`: conserva el estado anterior a la recuperación.
- `recovery/restauracion-integral`: contiene las correcciones de este informe.

No se encontraron archivos eliminados entre el commit de respaldo y el estado auditado. Las áreas principales modificadas por el catálogo y los cambios recientes incluyen portada, carrusel, fichas públicas, cotizador, agenda, servicios administrativos, Worker y dos migraciones del catálogo.

Los PR del catálogo identificados son [#16](https://github.com/AnimalsFriends/Afriends/pull/16) y [#18–#25](https://github.com/AnimalsFriends/Afriends/pull/25). El catálogo editorial se añadió de forma gradual; los PR describen pruebas aisladas y requisitos de configuración que no demuestran por sí mismos que el esquema, las imágenes o las fichas estén disponibles en el proyecto Supabase de producción.

## Comparación de la portada y los servicios

La portada histórica y la actual conservan la presentación del negocio, la sección de servicios, el cotizador, el formulario de contacto, header y footer. No hay evidencia en el respaldo revisado de testimonios o preguntas frecuentes; por tanto, no se clasifican como contenido perdido.

La portada actual presenta cuatro diapositivas destacadas y renderiza tarjetas desde `site.defaults.js` o Supabase. Las tarjetas conservan nombre, descripción, beneficios, precio cuando está definido y acceso al cotizador. Las fichas individuales amplían el catálogo y los enlaces se agregan solo para contenido publicado. En el PR #25 se retiró el enlace general «Ver opciones de servicio» que estaba debajo de las tarjetas; la navegación del header y los CTA de las tarjetas siguen ofreciendo acceso al cotizador.

No se restauró texto comercial histórico ni se inventaron tarifas, condiciones o servicios. Las capturas QA guardadas en el repositorio corresponden al commit `9ce1743` del 13 de noviembre de 2026; sirven como referencia histórica, no como verificación visual del estado actual:

| Vista | Captura histórica |
|---|---|
| Portada escritorio | [Antes](../../artifacts/qa/before/home-desktop.png) · [Después](../../artifacts/qa/after/home-desktop.png) |
| Portada móvil | [Antes](../../artifacts/qa/before/home-mobile.png) · [Después](../../artifacts/qa/after/home-mobile.png) |
| Tarjetas escritorio | [Servicios](../../artifacts/qa/after/services-cards-desktop.png) |
| Cotizador móvil | [Opciones](../../artifacts/qa/after/services-quote-mobile.png) · [Resumen](../../artifacts/qa/after/services-quote-summary-mobile.png) |
| Panel agenda escritorio | [Agenda](../../artifacts/qa/after/admin-agenda-desktop-mock.png) |

No hay captura histórica de fichas individuales. Se generaron capturas nuevas de la compilación local con Edge en modo de solo lectura:

| Vista actual local | Captura |
|---|---|
| Portada escritorio | [Portada](../../artifacts/qa/recovery/home-current-desktop.png) |
| Portada móvil simulada | [Móvil](../../artifacts/qa/recovery/home-current-mobile.png) |
| Acceso administrativo | [Inicio de sesión](../../artifacts/qa/recovery/admin-login-desktop.png) |

La captura de escritorio confirma que el punto de entrada ejecuta, monta el carrusel y muestra la navegación. Las imágenes remotas de Unsplash no cargan al abrir la compilación mediante `file://`; la captura móvil de Edge queda como referencia aproximada porque el viewport simulado no fue fiable. Se intentó una captura pública de solo lectura, pero no se generó un archivo. Por eso no se certifica el aspecto actual del sitio publicado, las fichas individuales ni las vistas administrativas después de iniciar sesión.

## Hallazgos y correcciones

### Arranque de JavaScript y cargadores permanentes

El archivo `src/controllers/HomeCarouselController.js` contenía dos importaciones del identificador `whatsappUrl`. Node confirmaba `SyntaxError: Identifier 'whatsappUrl' has already been declared`. Como `src/main.js` importa ese módulo antes de ejecutar el arranque, el navegador no montaba la portada ni el cotizador ni el formulario; los mensajes iniciales «Cargando…» quedaban visibles. El error también causaba que fallara la suite del carrusel.

Se eliminó la importación duplicada. Además, el bloque de error de `src/main.js` ahora retira el estado de carga, establece `aria-busy="false"` y ofrece un enlace funcional a WhatsApp si falla la carga dinámica del cotizador o el formulario.

El commit `7fb275a66967e2443a397084130fb6aed1fd19f9` introdujo esa importación duplicada el 16 de diciembre a las 11:19 (Bogotá). Cloudflare mostró una publicación de `afriends` al 100 % a las 11:30 del mismo día. La API consultada no expuso el SHA del código publicado, así que no se pudo confirmar si esa versión contiene el commit.

### Precios y tarjetas

La normalización aceptaba cero como precio fijo heredado. Esto podía presentar un precio desconocido como `$0 COP`, en conflicto con la configuración que distingue precio fijo, gratuito, por cotizar y sin definir. Se restableció la regla: cero solo representa «Gratis» cuando ese tipo está declarado explícitamente.

Las tarjetas de categorías sin imagen propia podían mostrar la fotografía del colegio como sustituto. Ahora muestran una marca accesible de «Imagen ilustrativa pendiente» en lugar de atribuir una imagen a otro servicio.

En pedidos compuestos únicamente por servicios por cotizar, el mensaje de WhatsApp ahora dice «Total estimado: Por cotizar» y nunca presenta un total de cero. También se ajustó la concordancia singular/plural de los pendientes.

### Agenda y administración

Los módulos de Agenda, Rutas, Gestión de clientes y mascotas, Finanzas, Seguimiento, Mensajes y Catálogo siguen presentes en `src/admin`. Se verificaron cambios recientes en vistas de agenda y proyecciones de mascotas. Tres pruebas contenían expectativas antiguas para el campo `foto_path`, el marcador de mascota sin foto y `nombre: null` en el contexto de empleado; se actualizaron para verificar el comportamiento actual.

### Supabase y Worker

Las migraciones locales del catálogo son `20261128142741_catalogo_servicios.sql` y `20261128170000_catalogo_imagenes_storage.sql`. La inspección encontró operaciones aditivas y no encontró `DROP TABLE`, borrado de filas ni `TRUNCATE` en esos dos archivos. No se ejecutó ninguna migración.

Los proyectos conectados `BD-AnimalsFriends` y `afriends-catalogo-validacion` aparecieron como inactivos. Se repitió la comprobación el 17 de diciembre de 2026 y ambos continúan inactivos. Las consultas de tablas e historial de migraciones no pudieron completarse por falta de conexión. Por ese motivo quedan sin verificar el esquema remoto, RLS, Storage, el estado de las fichas publicadas y los requisitos de configuración del Worker.

La API de Cloudflare confirmó que el Worker `afriends` sirve al 100 % la versión 63 (versión `72c3ff99-1706-4c60-9d42-d310f2ea457e`), publicada el 16 de diciembre de 2026 a las 11:30 (Bogotá). El código descargado identifica el proyecto `BD-AnimalsFriends` como origen de Supabase, pero la información de versión no contiene el SHA de Git; no se puede demostrar qué commit del repositorio generó ese despliegue. No se modificaron Worker, DNS, variables, secretos ni configuración de producción.

El 17 de diciembre se abrió la portada publicada en un navegador y se confirmó el fallo en ejecución: la consola informa `SyntaxError: Identifier 'whatsappUrl' has already been declared` al cargar `/src/controllers/HomeCarouselController.js`. En esa sesión, el cotizador y el formulario permanecieron en «Cargando…». Esto confirmó que la versión activa contenía el fallo corregido en la rama local.

Tras la autorización explícita del usuario, el commit `2c22c20215c7edbd576c4a589959dcd48124518f` se integró a `main` mediante el PR [#26](https://github.com/AnimalsFriends/Afriends/pull/26). CI pasó con build, auditoría y 275 pruebas. Cloudflare confirma la versión `e1106f8f-8d4d-4c0e-98a0-da92af160dfb` al 100 %, publicada el 17 de diciembre a las 14:09 (Bogotá). En una comprobación posterior del sitio, portada, servicios, cotizador y formulario se montaron correctamente; la consola ya no mostró errores, solo el aviso de que Supabase no responde y se usan valores locales. No se enviaron formularios.

## Validación ejecutada

| Validación | Resultado |
|---|---|
| `node --check` de carrusel y punto de entrada | Correcto |
| Pruebas focalizadas de carrusel, agenda, sesión, precios y datos estructurados | 68/68 aprobadas |
| `npm test` | 275/275 aprobadas |
| `npm run check` | Correcto: build de 5 páginas, 24 módulos precargados, auditoría con 0 errores y 0 avisos; 275/275 pruebas aprobadas |
| Integración remota con Supabase | No ejecutada; proyectos inactivos |
| Revisión visual local | Portada y acceso administrativo capturados; fotos remotas no disponibles por `file://`; viewport móvil no concluyente |
| Revisión visual publicada | Hecha en navegador: se confirmó el error de importación y los cargadores persistentes; no se cambió producción |
| Producción | Publicada y verificada; no se enviaron formularios |

El build reemplaza `dist/`. Antes de validarlo se preservó la carpeta `dist/` previa; al terminar se restauró con la misma cantidad de archivos (105) y el mismo tamaño total (879.732 bytes).

## Riesgos y pasos pendientes

1. Cuando `BD-AnimalsFriends` esté disponible, verificar tablas, migraciones, RLS, bucket, configuración de lectura del catálogo y contenido publicado, en modo de solo lectura.
2. Revisar las fichas individuales y el panel con datos de prueba y guardar capturas actuales de escritorio y móvil.
3. No se hicieron cambios ni migraciones en Supabase.

## Informe final

| Elemento | Resultado |
|---|---|
| Última versión funcional identificada | No certificable con la evidencia disponible. Referencia histórica: etiqueta `backup/main-pre-catalogo-servicios` en `9ce1743`. |
| Información recuperada | No se repuso contenido comercial histórico; la comparación no evidencia que la portada actual se haya reducido únicamente a cuatro tarjetas. |
| Funcionalidades recuperadas | Arranque público, cotizador y formulario funcionan; estado de error recuperable; precio desconocido ya no se presenta como cero; tarjeta genérica ya no atribuye otra fotografía. |
| Funcionalidades conservadas | Catálogo editorial, fichas, cotizador, formulario, navegación y módulos administrativos presentes en el repositorio. |
| Errores corregidos | Importación duplicada, interpretación de precios, imagen sustitutiva engañosa, fallback incompleto y expectativas de pruebas desactualizadas. |
| Cambios en Supabase | Ninguno. No se leyó ni modificó información de clientes o mascotas. |
| Pruebas ejecutadas | 275 aprobadas; cero fallidas. |
| Build | Correcto; auditoría con cero errores y cero avisos. |
| Riesgos pendientes | Corrección aún no publicada; Supabase inactivo, versión Cloudflare sin SHA correlacionado y fichas/datos remotos pendientes de verificación. |
| Rama de recuperación | `recovery/restauracion-integral`; integrada mediante PR #26. Respaldo: `backup/main-before-recovery-2026-12-16`. |
| Estado de producción | Publicada: Cloudflare versión `e1106f8f-8d4d-4c0e-98a0-da92af160dfb`, 100 % del tráfico. |
