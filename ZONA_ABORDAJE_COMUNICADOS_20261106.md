# Zona de abordaje · Centro Global de Comunicados

**Estado:** FUSIONADO en `main` · **NO desplegado** · espera la orden del propietario.
**PR:** #485 · **Migración:** `supabase/migrations/20261106090000_global_announcements.sql` · **Pendiente de aplicar en producción.**

> Fusionar no despliega: `vercel.json` tiene `git.deploymentEnabled: false`.

## Qué incluye
- `/admin/communications` (solo propietario): editor, selector de audiencia (empresa → grupos → personas), vista previa del alcance, historial, estados y auditoría.
- Banners en la plataforma (los no obligatorios se cierran y la preferencia se guarda) y avisos en la campana.
- Permisos: solo `profiles.role='owner'` crea, edita o publica. RLS de solo lectura y aislamiento entre empresas. No cambia permisos de ningún otro administrador.

## Orden obligatorio: primero la migración, después el despliegue
Si se despliega sin la migración, los banners no aparecen y el centro de avisos queda marcado como incompleto para todos los usuarios.

### 1. Aplicar la migración en producción (`codezero`, ref `kwfzhpapvpdatdfwhouf`)
Usa una de estas opciones:
- **Desde Claude:** pide "aplica la migración de comunicados" y aprueba la tarjeta de Supabase antes de 60 segundos.
- **Manual:** abre Supabase → proyecto `codezero` → SQL Editor, pega el archivo completo y ejecútalo.

### 2. Verificar
Ejecuta en el SQL Editor:
```sql
select to_regclass('public.platform_announcements')   is not null as anuncios,
       to_regclass('public.platform_announcement_dismissals') is not null as cierres,
       to_regclass('public.platform_announcement_audit') is not null as auditoria,
       (select count(*) from pg_proc where proname in ('announcement_save','announcement_set_status','announcement_dismiss','announcements_for_me','announcement_audience_count','can_manage_announcements')) as funciones; -- esperado: true, true, true, 6
select relname, relrowsecurity from pg_class where relname like 'platform_announcement%' and relkind='r'; -- RLS = true en las 3
```

### 3. Desplegar (solo con orden del propietario)
Haz un despliegue manual de `main` a producción en Vercel.

### 4. Prueba de humo después del despliegue
1. Entra como propietario a **Administrar → Comunicados**.
2. Crea un aviso de prioridad *Informativa*, audiencia "Todos" y expiración en 1 hora. Revisa que la vista previa diga "Llegará a N personas" y publícalo.
3. Revisa que el banner aparezca. Ciérralo y recarga: no debe volver a aparecer.
4. Con una cuenta de administrador que no sea propietario, abre `/admin/communications`: debe redirigir sin dar acceso.
5. Cancela el aviso de prueba y revisa que quede registrado en *Registro de auditoría*.

### Reversión
- Para quitar un aviso: desactívalo o cancélalo desde la propia sección.
- Para quitar la función: revierte el merge de #485 y vuelve a desplegar. Las tablas pueden quedarse, porque no afectan a nada más.

## Pruebas al fusionar
- `npm run test:announcements` (unitarias + PGlite con la migración real): PASS.
- `npx tsc --noEmit`: PASS.
- `npm test`: sin fallas nuevas; las fallas que aparecen ya existían en `main`.
- E2E en navegador: NOT RUN (advisory).

## Pendiente aparte
- **QA (`garciloga-qa`)** tiene una tabla `platform_announcements` anterior, con otras columnas, vacía y sin migración registrada. La migración fallará ahí hasta que se decida si se borra esa tabla.
- En producción tampoco están aplicadas las migraciones del repo del 4 y 5 de noviembre (`owner_vendor_budgets`, `talent_*`). Comunicados no depende de ellas.
