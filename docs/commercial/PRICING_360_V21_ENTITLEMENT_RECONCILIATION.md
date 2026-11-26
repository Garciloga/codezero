# Reconciliación de derechos v2.1 · 26 noviembre 2026

Inventario de 26 módulos según catálogo aprobado, con 1 vínculo comercial exacto existente (Time Tracking), claves anteriores que requieren revisión y rutas/servicios por reconciliar. El nuevo catálogo no otorga derechos. El recomputador anterior establece seat_limit=0 para los derechos por plan: representa toda la organización y no puede reutilizarse directamente para imponer licencias v2.1. El endpoint actual combina derechos de módulos y Enterprise Live; se deben preservar ambas fuentes, sin reducir contratos anteriores ni activar módulos no comprados.

| Módulo | Clasificación | Clave anterior | Revisión |
|---|---|---|---|
| organization | route_review | — | Membresía, cupo y permisos de organigrama; no grant global. |
| time_tracking | exact_legacy_link | time_tracking | Vínculo exacto confirmado; falta certificar límites v2.1 por asiento y acciones. |
| time_off | legacy_key_review | time_off | Clave anterior conocida; feature-catalog todavía planned; verificar rutas y RLS reales. |
| documents | route_review | — | Rutas documentos existen; catálogo funcional desactualizado, revisar privacidad y firmas. |
| pocket | route_review | — | Es una experiencia móvil; respetar perfil Clásico/Pocket y permisos de módulos. |
| advanced_policies | shared_gate_review | time_tracking | Comparte derecho antiguo con asistencia; separar privilegio de configuración avanzada. |
| presence_shield | route_review | — | GPS/QR requiere gate propio, políticas y acceso por rol. |
| signatures | route_review | — | Ruta de firmas existe; validar acceso y consumo externo. |
| performance | legacy_key_review | performance_reviews | Reconciliar 90/180/360, ciclos y evaluadores externos; no heredar allowance antigua. |
| people_analytics | route_review | — | Verificar alcance de equipo y datos sensibles. |
| onboarding | route_review | — | Verificar incorporación propia y gestión; offboarding separado. |
| one_on_ones | route_review | — | Privacidad de conversaciones y alcance jerárquico. |
| academy | legacy_key_review | academy | No asumir que la clave cubre todo contenido, cursos y formación por puesto. |
| prisma | shared_gate_review | learning | Learning antiguo no equivale a licencia especializada ni autorización empresarial. |
| skills | route_review | — | Verificar evidencias, pasaporte y alcance de equipo. |
| growth | route_review | — | Verificar movilidad, mentoría y consentimiento. |
| business_intelligence | route_review | — | Derechos de inteligencia y aprobación empresarial independiente. |
| succession | route_review | — | Permisos de continuidad y datos de personas. |
| enterprise_support | contract_only | — | Soporte e integraciones por contrato, no grant genérico. |
| inventory_office | separate_offer | — | Sin ruta inventory identificada en este árbol; verificar integración con main. |
| inventory_business | separate_offer | — | Sin ruta inventory identificada en este árbol; validar sucursales y segregación. |
| screening | separate_offer | screening | Clave antigua incluida en Core; nuevo precio por expediente. No tocar contrato anterior. |
| nara_advanced | separate_offer | — | No equivale a Nara Conocimiento; delimitar alcance y consumo. |
| talent | separate_offer | talent | Servicio y catálogo independientes; no activar por plan general. |
| harkat | separate_offer | — | Revisar si es exclusivamente herramienta interna, no conceder acceso comercial. |
| finance | separate_offer | — | No conceder acceso de operador ni nómina; alcance por contrato. |

Vista previa acumulativa: Free 5 ámbitos limitados, Essential 5, Professional 12, 360° 18, Enterprise 19; 7 ofertas separadas. Los 26 módulos siguen sin certificación v2.1. La función de revisión no concede nada, exige membresía y organización, conserva política interna y contratos previos. No se escribe ninguna tabla de derechos. No se debe conectar a una ruta ni endpoint como autorización. Los servicios independientes requieren contrato y permisos propios. Falta decidir límites reales, verificar cada gate/rol, asignaciones de asiento, RLS, revocación, periodos y pruebas de usuario. Inventory no aparece como ruta en el árbol de esta rama; reconciliar con main. 15 comprobaciones de lógica en memoria satisfactorias; suite y build pendientes.
