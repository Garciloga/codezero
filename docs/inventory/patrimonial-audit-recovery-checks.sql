-- DRAFT — Bloque 3, Frente 8 (ronda 2). NOT RUN.
-- Comprobaciones rollback-seguras de la reconciliación de cargas abandonadas
-- y objetos huérfanos (procedimiento en
-- abandoned-uploads-and-orphans-reconciliation.md).
-- Ejecutar SOLO en QA autorizada, dentro de esta transacción con rollback.
-- No modifica nada: las secciones 1 y 6 abortan ante violaciones de
-- invariantes; las secciones 2–5 solo informan candidatos a conciliar.
-- Las secciones 6b–6c exigen aplicadas las migraciones de esta ronda
-- (inventory_patrimonial_audits / inventory_command_failures); si aún no
-- están instaladas, comentarlas antes de ejecutar.
begin;

-- §1. VIOLACIÓN: actas de daño (o de cualquier tipo) duplicadas por evento.
-- Un evento de custodia admite una sola acta por tipo; varias actas de daño
-- del mismo evento necesitan un identificador de incidencia propio (gate:149).
do $$
declare dup bigint;
begin
 select count(*) into dup from (
  select organization_id, custody_event_id, kind
  from public.inventory_asset_documents
  group by organization_id, custody_event_id, kind having count(*) > 1
 ) d;
 if dup > 0 then raise exception 'duplicate asset documents per event+kind: %', dup; end if;
end $$;

-- §2. CANDIDATOS: intents de responsiva abandonados (>24 h sin completar ni
-- acreditar). No aborta: son el trabajo a conciliar (caso 1 del documento).
select 'abandoned_intent' as check_name, i.id as intent_id, i.asset_id, i.actor_id,
  i.created_at, now() - i.created_at as age, i.file_id
from public.inventory_responsiva_intents i
where i.completed_at is null and i.sha256 is null
  and i.created_at < now() - interval '24 hours'
order by i.created_at;

-- §3. CANDIDATOS: objetos huérfanos en el bucket privado (bytes sin
-- metadatos ni intent). No aborta: se concilian uno por uno (caso 2).
select 'orphan_object' as check_name, o.name as object_path, o.created_at,
  o.metadata->>'size' as size_bytes
from storage.objects o
where o.bucket_id = 'inventory-asset-evidence'
  and not exists(select 1 from public.emp_doc_files f where f.object_path = o.name)
  and not exists(select 1 from public.inventory_responsiva_intents i
    where o.name = i.organization_id::text || '/' || i.signer_id::text || '/' || i.file_id::text)
order by o.created_at;

-- §4. CANDIDATOS: metadatos colgados tras revocación (emp_doc_files cuyo
-- objeto ya no existe) y objetos sin metadato (duplicado de §3 en sentido
-- inverso). No aborta: se concilian según el caso 3.
select 'dangling_metadata' as check_name, f.id as file_id, f.object_path, f.created_at
from public.emp_doc_files f
where not exists(select 1 from storage.objects o where o.bucket_id = 'inventory-asset-evidence' and o.name = f.object_path)
order by f.created_at;

-- §5. CANDIDATOS: conflictos de snapshot en conteos abiertos o enviados
-- (la revisión del saldo cambió desde la foto del conteo). No aborta:
-- el rechazo de count_approve es la protección funcionando (caso 5).
select 'snapshot_conflict' as check_name, s.id as session_id, s.product_id, s.location_id,
  s.snapshot_revision, b.revision as current_revision, s.status
from public.inventory_count_sessions s
join public.inventory_stock_balances b
  on b.organization_id = s.organization_id and b.product_id = s.product_id
  and b.location_id = s.location_id and b.lot_id is not distinct from s.lot_id
where s.status in ('open','submitted') and b.revision <> s.snapshot_revision
order by s.created_at;

-- §6a. VIOLACIÓN: fallos resueltos o muertos sin resolución registrada.
do $$
declare bad bigint;
begin
 select count(*) into bad from public.inventory_command_failures
 where status in ('resolved','dead') and (resolved_at is null or resolved_by is null);
 if bad > 0 then raise exception 'failures resolved without record: %', bad; end if;
end $$;

-- §6b. VIOLACIÓN (requiere migración patrimonial de esta ronda): auditoría
-- cerrada con líneas pendientes.
do $$
declare bad bigint;
begin
 select count(*) into bad
 from public.inventory_patrimonial_audits a
 join public.inventory_patrimonial_audit_lines l
   on l.organization_id = a.organization_id and l.audit_id = a.id
 where a.status = 'closed' and l.disposition = 'pending';
 if bad > 0 then raise exception 'closed audit with pending lines: %', bad; end if;
end $$;

-- §6c. VIOLACIÓN (requiere migración patrimonial de esta ronda): líneas de
-- existencias sin sesión de conteo o líneas huérfanas sin auditoría.
do $$
declare bad bigint;
begin
 select count(*) into bad from public.inventory_patrimonial_audit_lines l
 where (l.kind = 'stock' and l.count_session_id is null)
    or not exists(select 1 from public.inventory_patrimonial_audits a
      where a.organization_id = l.organization_id and a.id = l.audit_id);
 if bad > 0 then raise exception 'orphan or session-less audit lines: %', bad; end if;
end $$;

rollback;
-- Fin. Si la transacción hizo rollback sin excepciones, las secciones de
-- violación están en cero y las secciones de candidatos muestran el trabajo
-- pendiente de conciliar según el procedimiento.
