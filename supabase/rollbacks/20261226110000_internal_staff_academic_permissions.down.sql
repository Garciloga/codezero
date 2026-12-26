-- Quita las funciones del equipo interno. No borra personas, permisos ni bitácora; la pantalla dejará de guardar cambios.
drop function if exists public.platform_apply_staff_change(uuid,uuid,text,text,text,text);
drop function if exists public.platform_complete_staff_invitation(uuid,uuid,text,text);
