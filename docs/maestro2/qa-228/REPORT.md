# Prompt Maestro 2 · QA del PR #228

Base verificada: `5d32b5ff7db984462839063bf32b60b30e4a2384`. Fecha: 2026-10-23.

Estado corresponde a aceptación integral del alcance PM2. «Pendiente» significa medición pendiente; muchos módulos ya contienen código. La existencia de archivos o un reporte antiguo no prueba aceptación. No hay porcentajes funcionales asignados por documentación. Criterios y pesos previos a medición: [criterios y pesos del ciclo 01](https://github.com/Garciloga/codezero/blob/0d6636d4ee9e0555b5313233c2c107a4c33291db/docs/maestro2/requirements.json).

| # | Implementación | Desarrollo % | QA % | Preparación % | Restante % | Estado |
|---|---|---|---|---|---|---|
| 01 | Rediseño global | N/D | N/D | N/D | N/D | pendiente |
| 02 | Responsive integral | N/D | N/D | N/D | N/D | pendiente |
| 03 | Aplicación iOS | N/D | N/D | N/D | N/D | bloqueada |
| 04 | Personalización global | N/D | N/D | N/D | N/D | pendiente |
| 05 | Academy Builder | N/D | N/D | N/D | N/D | en desarrollo |
| 06 | Contenido académico | N/D | N/D | N/D | N/D | pendiente |
| 07 | Cohorts | N/D | N/D | N/D | N/D | pendiente |
| 08 | Knowledge Hub | N/D | N/D | N/D | N/D | pendiente |
| 09 | Mentor | N/D | N/D | N/D | N/D | pendiente |
| 10 | Scenario Pro | N/D | N/D | N/D | N/D | pendiente |
| 11 | Laboratorios interactivos | N/D | N/D | N/D | N/D | pendiente |
| 12 | Evaluaciones adaptativas | N/D | N/D | N/D | N/D | pendiente |
| 13 | Proyectos integradores | N/D | N/D | N/D | N/D | pendiente |
| 14 | Actividades por voz | N/D | N/D | N/D | N/D | pendiente |
| 15 | Certificados y portafolio | N/D | N/D | N/D | N/D | pendiente |
| 16 | SkillProof Pocket académico | N/D | N/D | N/D | N/D | pendiente |
| 17 | Skills 360° | N/D | N/D | N/D | N/D | pendiente |
| 18 | Growth Planner | N/D | N/D | N/D | N/D | pendiente |
| 19 | Scheduler | N/D | N/D | N/D | N/D | pendiente |
| 20 | Compliance | N/D | N/D | N/D | N/D | pendiente |
| 21 | Partner Academy | N/D | N/D | N/D | N/D | pendiente |
| 22 | CRM interno | N/D | N/D | N/D | N/D | pendiente |
| 23 | Administración avanzada | N/D | N/D | N/D | N/D | pendiente |
| 24 | Learning Impact | N/D | N/D | N/D | N/D | pendiente |
| 25 | Analítica avanzada | N/D | N/D | N/D | N/D | pendiente |
| 26 | API e integraciones | N/D | N/D | N/D | N/D | pendiente |
| 27 | Single Sign-On | N/D | N/D | N/D | N/D | pendiente |
| 28 | Skill Passport | N/D | N/D | N/D | N/D | pendiente |
| 29 | Tutor IA opcional | N/D | N/D | N/D | N/D | pendiente |
| 30 | Movilidad interna | N/D | N/D | N/D | N/D | pendiente |
| 31 | Vacantes externas opcionales | N/D | N/D | N/D | N/D | pendiente |
| 32 | Inversiones y recuperación | N/D | N/D | N/D | N/D | pendiente |
| 33 | Proyecciones financieras | N/D | N/D | N/D | N/D | pendiente |
| 34 | CFDI integral | N/D | N/D | N/D | N/D | pendiente |
| 35 | Control financiero | N/D | N/D | N/D | N/D | pendiente |
| 36 | Internacionalización | N/D | N/D | N/D | N/D | pendiente |
| 37 | Accesibilidad y rendimiento | N/D | N/D | N/D | N/D | pendiente |
| 38 | Seguridad integral | N/D | N/D | N/D | N/D | pendiente |
| 39 | Certificación E2E global | N/D | N/D | N/D | N/D | pendiente |
| 40 | Releases | N/D | N/D | N/D | N/D | pendiente |
| 41 | Infraestructura y capacidad | N/D | N/D | N/D | N/D | pendiente |
| 42 | Operación institucional | N/D | N/D | N/D | N/D | pendiente |

Total: 42. Terminadas verificadas con este denominador: 0; en desarrollo integral: 1; en QA integral: 0; bloqueadas: 1; listas para desplegar: 0; pendientes de evaluación integral: 40. Estos conteos no invalidan entregas anteriores. Avance global ponderado y restante: N/D.

## Dependencias y límites

- 05–16 dependen de publicación curricular, permisos y evidencias privadas; 17–25 reutilizan academia y jerarquía empresarial.
- 26–28 requieren identidad, consentimiento y aislamiento empresarial; 29 permanece desactivado.
- 31 requiere autorización de fuentes y activación comercial; 34 requiere proveedor fiscal y sandbox; no se activa timbrado real.
- 36–41 son controles transversales; aprobar este incremento no aprueba módulos completos.
- PM1 completo no fue suministrado: conservar exclusiones explícitas de checkout USD, soporte, centro móvil, altas/bajas y BI operativo. Conciliar el documento original antes de asignar pesos compartidos.
- Intervención humana: Apple Developer/firma y Mac para QA; PAC y datos fiscales; precios y contratos; presupuesto/proveedores; contacto institucional y materiales de marca. No se contrataron servicios.

## Resultado del QA solicitado

Fuente funcional: c61ed4b7; head inicial verificado 149e13f4. La aplicación no se modificó durante este QA.

- Migración aplicada exclusivamente en garciloga-qa, lfbviwinvgcydgcpfezp, registrada como 20261024004640 / pm2_academic_lesson_prerequisites_qa.
- 19 controles reales SQL/RPC/RLS PASS: edición, stale hash, cuatro ojos, publicación, lecturas, aislamiento, versiones, archivo, constraint y rollback.
- 6 llamadas simultáneas a la misma lectura PASS: una fila; curso sintético eliminado.
- 9 escenarios de navegador Chromium PASS, con Next real y PostgreSQL PGlite real; Auth es sintético. Incluye 12 comprobaciones de desbordamiento (editor y curso en seis anchuras).
- Cero cursos remotos sintéticos y cero usuarios Auth de este QA al terminar; 7 perfiles activos conservados.
- Seguridad: validación CHECK habilitada, RPC invoker y ejecución de cliente denegada. Asesor antes/después sin diferencias: 70 avisos INFO de RLS sin política y 1 WARN de protección de contraseñas filtradas desactivada. El acceso editorial por servidor está cerrado para clientes; no se añaden políticas abiertas para silenciar avisos.

**Dictamen: QA de SQL/RLS remoto y recorrido local de navegador aprobado en su alcance. Aceptación web remota pendiente; no listo para certificar/desplegar integralmente.**

Bloqueados/no ejecutados: login contra Supabase Auth real, Preview del SHA, WebKit (bibliotecas del host ausentes), QA visual EN/PT/FR, dispositivo móvil físico y rollback completo de esquema remoto. Las credenciales recuperables de una rama antigua eran un marcador inválido; claves sensibles actuales no son exportables por la conexión. No se restablecieron contraseñas ni se enviaron correos.

Incidencias del arnés resueltas: referencia ambigua a content en el SQL de aceptación (se calificó con alias); diferencia 127.0.0.1/localhost en redirecciones locales que provocaba bloqueo CSP (se alineó el origen del navegador). Ninguna implicó cambiar la aplicación o relajar permisos.

Evidencia: [remote-qa.json](evidence/remote-qa.json), [browser-result.json](evidence/browser-result.json), capturas [320 px](evidence/locked-320.png) y [1440 px](evidence/locked-1440.png). La suite global 1143/1143 y build del incremento se mantienen como evidencia del ciclo 03; no se presentan como reejecutados en este QA porque no cambió código de producto.

Aviso de contraseñas: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection. Avisos RLS: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy. No se modificaron políticas globales fuera del alcance.
