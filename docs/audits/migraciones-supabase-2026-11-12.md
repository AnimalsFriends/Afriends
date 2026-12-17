# Auditoría de conciliación de migraciones Supabase

Fecha: 2026-11-12 (America/Bogota)  
Proyecto: `BD-AnimalsFriends` (`xjpivjxagyzeeqinlzkz`)  
Alcance: diagnóstico y preparación; **sin escrituras remotas, despliegues ni reparación del historial**.

## Dictamen

El esquema remoto ya contiene el resultado funcional de:

1. `mensajes_admin_empleado`;
2. `agenda_empleados_y_horario_opcional`;
3. `operacion_empleado_resiliente`.

Esos objetos aparecieron durante la auditoría, pero el historial remoto continúa con solo tres entradas:

| Versión remota | Nombre |
|---|---|
| `20261011183639` | `esquema_inicial_animalsfriends` |
| `20261022154554` | `responsable_mascota` |
| `20261022154607` | `mascotas_propias_permanentes` |

Por tanto, el esquema está funcionalmente adelantado respecto del historial. **No se debe ejecutar `supabase db push`, ni volver a aplicar las tres migraciones locales pendientes, ni marcar migraciones antiguas como aplicadas.** En particular, la migración de agenda no es reentrante: intentaría agregar otra vez `citas_horario_opcional_ok` y fallaría porque esa restricción ya existe.

La salida segura es una conciliación hacia adelante: conservar la historia divergente como evidencia, alinear localmente los tres archivos que representan el historial remoto y crear migraciones nuevas, idempotentes y con timestamps posteriores, que converjan y endurezcan el esquema actual. Esas migraciones nuevas deberán registrarse únicamente cuando se ejecuten de verdad, después de aprobación.

## Evidencia remota de solo lectura

### Datos e integridad

| Comprobación | Resultado |
|---|---:|
| Citas | 3 |
| Filas en `cita_empleados` | 3 |
| Citas sin `fecha_servicio` | 0 |
| Citas sin asignación | 0 |
| Empleado principal no replicado | 0 |
| Asignaciones huérfanas | 0 |
| Asignaciones a empleados inactivos | 0 |
| Horarios incompletos o inválidos | 0 |
| Mensajes existentes | 0 |
| Paradas diarias existentes | 0 |

La revisión usó únicamente conteos y validaciones agregadas; no leyó nombres, teléfonos, mensajes ni otros datos personales.

### RLS y privilegios efectivos

- `mensajes_equipo` tiene RLS; `authenticated` conserva solo `SELECT` directo. `INSERT` y `UPDATE` directos están revocados y las escrituras pasan por RPC.
- `cita_empleados` tiene RLS, política total para admin y lectura exclusiva de la asignación propia para empleado.
- `citas.empleado_ve_sus_citas` reconoce empleado principal y secundario.
- `paradas_dia` permite al empleado insertar únicamente `parada_id` y `fecha`; no puede insertar `estado` ni escribir `sincronizado_en`.
- El empleado puede actualizar `estado`, `motivo` y `ocurrido_cliente_en`; la hora autoritativa permanece en el trigger.
- `mascota_asignada_a_mi(uuid)` incluye `cita_empleados`, conserva `SECURITY DEFINER`, `search_path = ''`, niega ejecución a `PUBLIC`/`anon` y concede ejecución a `authenticated`.
- `guardar_cita_agenda` es `SECURITY INVOKER`, por lo que sigue sujeto a RLS.

## Comparación de las 19 migraciones locales

| Grupo local | Correspondencia remota | Estado |
|---|---|---|
| `20261005121608` a `20261012120000` (14 archivos) | Consolidado en `20261011183639_esquema_inicial_animalsfriends` | El esquema principal coincide funcionalmente, pero los timestamps no coinciden. |
| `20261022120100_responsable_mascota` | `20261022154554_responsable_mascota` | Mismo DDL y función; la versión remota añade `REVOKE`/`GRANT` explícitos. |
| `20261022120200_mascotas_propias_permanentes` | `20261022154607_mascotas_propias_permanentes` | Coincidencia funcional. |
| `20261022120000_mensajes_admin_empleado` | Sin entrada de historial | El objeto ya existe fuera del historial. |
| `20261024120000_agenda_empleados_y_horario_opcional` | Sin entrada de historial | El objeto ya existe fuera del historial; no se puede reaplicar tal cual. |
| `20261111120000_operacion_empleado_resiliente` | Sin entrada de historial | El objeto ya existe fuera del historial. |

La migración local de responsable no pierde hoy el permiso porque `CREATE OR REPLACE FUNCTION` conserva el ACL de la función anterior. Aun así, el archivo local no representa exactamente la migración remota. La versión canónica debe conservar explícitamente:

```sql
revoke all on function public.mascota_asignada_a_mi(uuid) from public, anon;
grant execute on function public.mascota_asignada_a_mi(uuid) to authenticated;
```

No se debe volver a ejecutar el `ALTER TABLE` de responsable para “igualar” el historial: la columna, FK `ON DELETE SET NULL`, índice, datos y ACL efectivos ya son correctos.

## Hallazgos y riesgos

### Críticos

1. **Deriva entre esquema e historial.** El remoto tiene los objetos finales, pero no registra las migraciones que los produjeron. Un push convencional intentaría conciliar por timestamp, no por equivalencia semántica.
2. **La carpeta activa local no representa el historial remoto.** Hay 19 versiones locales frente a 3 remotas consolidadas. `db push` no es un procedimiento válido mientras siga así.
3. **La documentación reciente quedó obsoleta.** `supabase/README_REVISION.md` afirma que faltan objetos que ahora existen.

### Altos

1. **Reaplicar agenda fallaría.** La migración elimina `citas_horas_ok`, pero agrega `citas_horario_opcional_ok` sin comprobar si ya existe.
2. **Rollback destructivo de mensajes.** El rollback actual elimina tabla y mensajes. No debe utilizarse una vez exista información operativa.
3. **`mensajes_equipo.empleado_id ON DELETE CASCADE`.** Borrar un empleado eliminaría su conversación. El modelo general del proyecto desactiva empleados y conserva historia; se recomienda cambiar a `ON DELETE RESTRICT` en una migración futura revisada.

### Medios

1. Faltan índices de cobertura para `cita_empleados.empleado_id` y `mensajes_equipo.remitente_user_id`, confirmados por el asesor de rendimiento.
2. `cita_empleados` y `mensajes_equipo` no tienen trigger de auditoría. No conviene copiar el cuerpo de los mensajes a `historial_cambios`; para asignaciones sí conviene una auditoría específica que no guarde PII innecesaria.
3. `tg_paradas_dia_marcar()` conserva `EXECUTE` para `PUBLIC`/`anon` por el privilegio predeterminado. Una función trigger no se invoca como RPC normal, pero el ACL debe cerrarse por mínimo privilegio.
4. Los asesores siguen reportando una función con `search_path` mutable (`tg_set_updated_at`) y funciones `SECURITY DEFINER` expuestas a `authenticated`. Las RPC de mensajes son intencionales y validan `auth.uid()`; los helpers de RLS requieren una revisión separada antes de moverlos a un esquema privado.

### Repositorio

- El cambio de CI que agrega `npm ci` es correcto y necesario porque ahora existe `package-lock.json` y PGlite está fijado a `0.5.16`.
- El commit de conciliación añadió un proyecto completo `ForgeLock-Web-Starter/`. Agregarlo luego a `.gitignore` no lo saca del índice: permanece versionado. Debe tratarse como cambio ajeno a esta conciliación y revisarse por separado.
- No se encontró un `AGENTS.md` aplicable en la raíz de Animals Friends. El único nuevo está dentro de `ForgeLock-Web-Starter/` y solo gobierna ese subárbol.

## ¿Debe mensajes aplicarse antes que agenda?

No existe dependencia SQL entre `mensajes_equipo` y agenda. Mensajes depende de `empleados`, `es_admin()` y `empleado_actual_id()`; agenda depende de `citas`, `empleados` y esas mismas funciones. La dependencia obligatoria es:

```text
agenda/cita_empleados → operacion_empleado_resiliente
```

Para trazabilidad se recomienda mantener mensajes primero, luego agenda y finalmente operación. La falla o reversión de mensajes no debe bloquear agenda.

## Orden exacto propuesto

Los tres archivos antiguos no deben aplicarse otra vez. Deben conservarse sin cambios en un directorio histórico fuera de `supabase/migrations/` y reemitirse como migraciones de conciliación con timestamps nuevos:

1. `20261112HHMM00_conciliar_mensajes_equipo.sql`
2. `20261112HHMM01_conciliar_agenda_empleados.sql`
3. `20261112HHMM02_conciliar_operacion_empleado.sql`

Antes de generarlos, la carpeta activa debe contener representaciones locales de las tres versiones que sí figuran remotamente:

1. `20261011183639_esquema_inicial_animalsfriends.sql`
2. `20261022154554_responsable_mascota.sql`
3. `20261022154607_mascotas_propias_permanentes.sql`

Esto no repara ni modifica la tabla remota de historial. Solo hace que el repositorio represente la historia real. Los 19 archivos actuales deben preservarse en `supabase/history/pre_conciliacion_20261112/` para auditoría, sin cambiar su contenido.

## SQL de preflight y endurecimiento propuesto

Este SQL es una base para las migraciones nuevas; **no está autorizado para producción**.

```sql
-- Abortar si el cambio fuera de historial dejó un estado parcial.
do $$
begin
  if to_regclass('public.mensajes_equipo') is null
     or to_regclass('public.cita_empleados') is null then
    raise exception 'El esquema previo no contiene todos los objetos esperados';
  end if;

  if exists (select 1 from public.citas where fecha_servicio is null) then
    raise exception 'Hay citas sin fecha_servicio';
  end if;

  if exists (
    select 1
    from public.citas c
    where c.empleado_id is not null
      and not exists (
        select 1 from public.cita_empleados ce
        where ce.cita_id = c.id and ce.empleado_id = c.empleado_id
      )
  ) then
    raise exception 'Hay empleados principales no replicados en cita_empleados';
  end if;
end
$$;

-- Índices para FK y filtros RLS.
create index if not exists cita_empleados_empleado_idx
  on public.cita_empleados (empleado_id, cita_id);
create index if not exists mensajes_equipo_remitente_idx
  on public.mensajes_equipo (remitente_user_id);

-- ACL explícito de la función divergente y del trigger.
revoke all on function public.mascota_asignada_a_mi(uuid) from public, anon;
grant execute on function public.mascota_asignada_a_mi(uuid) to authenticated;
revoke all on function public.tg_paradas_dia_marcar() from public, anon, authenticated;
```

Las migraciones de conciliación deberán incluir las definiciones completas e idempotentes de tablas, columnas, constraints, funciones, políticas y grants; el bloque anterior por sí solo no sustituye esas definiciones para un entorno nuevo.

Para volver idempotente la restricción de agenda:

```sql
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.citas'::regclass
      and conname = 'citas_horario_opcional_ok'
  ) then
    alter table public.citas
      add constraint citas_horario_opcional_ok
      check (
        (inicio is null and fin is null)
        or (inicio is not null and fin is not null and fin > inicio)
      );
  end if;
end
$$;
```

El cambio de FK de mensajes debe prepararse como una migración independiente o como parte del primer paso, después de respaldo:

```sql
alter table public.mensajes_equipo
  drop constraint mensajes_equipo_empleado_id_fkey,
  add constraint mensajes_equipo_empleado_id_fkey
    foreign key (empleado_id)
    references public.empleados(id)
    on delete restrict;
```

## Validación aislada realizada

Se ejecutó PostgreSQL embebido PGlite `0.5.16` con stubs mínimos de `auth` y `storage`, datos exclusivamente sintéticos y esta secuencia:

1. las 14 migraciones que reproducen el esquema remoto consolidado;
2. responsable con el ACL remoto explícito;
3. mascotas propias;
4. mensajes;
5. agenda;
6. operación resiliente;
7. rollback no destructivo de operación.

Resultados:

- prueba de integración de migraciones: 5/5;
- suite completa: 266/266;
- `npm run check`: build correcto, 0 errores, 0 avisos y 266/266 pruebas.

Esta prueba valida sintaxis, orden, constraints, RLS y grants en PostgreSQL. No reemplaza una prueba posterior con Supabase Auth/PostgREST real en una rama aislada. No se creó esa rama porque sería un cambio remoto y requiere aprobación.

## Plan de reversión no destructivo

La reversión preferida es roll-forward:

1. **Mensajes:** revocar temporalmente `EXECUTE` de las dos RPC y `SELECT` de la tabla; conservar tabla y filas. No ejecutar el rollback actual que hace `DROP TABLE`.
2. **Agenda:** revocar `EXECUTE` de `guardar_cita_agenda`, retirar la interfaz nueva y restaurar temporalmente la política de lectura por empleado principal; conservar `fecha_servicio`, columnas nullable, `cita_empleados` y sus filas.
3. **Operación:** retirar `empleado_prepara_sus_paradas`, volver a permisos de actualización anteriores y restaurar la función previa; conservar `ocurrido_cliente_en`, `sincronizado_en` y datos.
4. **Índices/ACL:** no requieren reversión urgente; son aditivos o restrictivos. Cualquier relajación de ACL exige otra revisión.

Antes de cambios remotos: respaldo lógico verificado y, si el plan lo permite, PITR/snapshot. No usar rollbacks que borren tablas o asignaciones.

## Procedimiento de despliegue futuro

1. Congelar escrituras administrativas durante la ventana corta de migración.
2. Respaldar esquema y datos; registrar conteos de preflight.
3. Reorganizar localmente la historia y ejecutar `supabase migration list --linked`; deben verse solo las tres versiones remotas y las tres nuevas pendientes.
4. Ejecutar `supabase db push --dry-run --linked`; debe listar exactamente las migraciones nuevas. Con CLI v3, usar siempre `--linked` explícito.
5. Crear una rama/proyecto aislado Supabase, solo después de aprobación, y validar admin/empleado mediante Auth y PostgREST reales.
6. Ejecutar pruebas de RLS: empleado ajeno, empleado principal, empleado secundario, admin y anon.
7. Solicitar aprobación final para producción mostrando dry-run, respaldo, SQL, locks esperados y rollback.
8. Aplicar una migración por vez y verificar conteos, constraints, funciones, políticas, grants y asesores después de cada una.
9. Ejecutar smoke tests del panel. No desplegar frontend si la validación SQL/RLS falla.

## Criterios de aprobación

- Ninguna migración local histórica se marca artificialmente como aplicada.
- El dry-run no intenta ejecutar las 19 versiones antiguas.
- Las tres citas conservan fecha y asignación.
- No hay acceso anónimo a tablas o RPC nuevas.
- Empleado secundario ve únicamente sus citas y fichas autorizadas.
- Empleado solo inserta la fila mínima de su propia parada.
- Mensajes y asignaciones sobreviven a una reversión funcional.
- Los asesores no introducen hallazgos críticos nuevos.

