/**
 * Textos del panel del reloj (inicio, asistencia y cámara de presencia). La clave es el texto en
 * español y {x}, {y} son datos que nunca se traducen. Sin traducción se muestra el español.
 */
export type Row=readonly [en:string,pt:string,fr:string];
export type Params={x?:string|number;y?:string|number};
export type ClockText=(value:string,params?:Params)=>string;
export const CLOCK_PANEL_COPY:Readonly<Record<string,Row>>={
 // Estados
 'Fuera de turno':['Off shift','Fora do turno','Hors service'],
 'Trabajando':['Working','Trabalhando','Au travail'],
 'En descanso':['On a break','Em descanso','En pause'],
 'En comida':['At lunch','Em almoço','En pause repas'],
 'Jornada terminada':['Workday finished','Jornada encerrada','Journée terminée'],
 'Cerrada automáticamente':['Closed automatically','Encerrada automaticamente','Clôturée automatiquement'],
 'Consultando…':['Checking…','Consultando…','Consultation…'],
 // Panel
 'Mi asistencia: control de jornada':['My attendance: workday controls','Minha presença: controle da jornada','Ma présence : suivi de la journée'],
 'Mi asistencia del plan gratuito':['My attendance on the free plan','Minha presença no plano gratuito','Ma présence avec l’offre gratuite'],
 'OPERACIÓN · MI JORNADA':['OPERATIONS · MY WORKDAY','OPERAÇÃO · MINHA JORNADA','OPÉRATIONS · MA JOURNÉE'],
 'MI JORNADA · PLAN FREE':['MY WORKDAY · FREE PLAN','MINHA JORNADA · PLANO FREE','MA JOURNÉE · OFFRE FREE'],
 'Mi jornada':['My workday','Minha jornada','Ma journée'],
 'Organización:':['Organization:','Organização:','Organisation :'],
 'Entrada, pausas y salida en un solo lugar.':['Clock in, take breaks and clock out in one place.','Entrada, pausas e saída em um só lugar.','Arrivée, pauses et sortie au même endroit.'],
 'TIEMPO DEL SEGMENTO ACTIVO':['CURRENT STRETCH','TEMPO DO TRECHO ATUAL','DURÉE DE LA SÉQUENCE EN COURS'],
 'TIEMPO REGISTRADO HOY':['TIME RECORDED TODAY','TEMPO REGISTRADO HOJE','TEMPS ENREGISTRÉ AUJOURD’HUI'],
 '{x} minutos pagables aproximados':['About {x} payable minutes','Cerca de {x} minutos remuneráveis','Environ {x} minutes payables'],
 'Registrar entrada':['Clock in','Registrar entrada','Pointer l’arrivée'],
 'Registrar salida':['Clock out','Registrar saída','Pointer la sortie'],
 'Pausa / descanso':['Lunch break','Pausa para almoço','Pause repas'],
 'Descanso':['Rest break','Descanso','Repos'],
 'Iniciar pausa / descanso':['Start a break','Iniciar pausa / descanso','Commencer une pause'],
 'Finalizar descanso':['End break','Encerrar descanso','Terminer la pause'],
 'Finalizar pausa · Reanudar':['End break · Resume','Encerrar pausa · Retomar','Terminer la pause · Reprendre'],
 'Aún no hay descansos configurados para esta jornada.':['No breaks are set up for this workday yet.','Ainda não há pausas configuradas para esta jornada.','Aucune pause n’est encore configurée pour cette journée.'],
 'Presence Shield · Escanea con tu cámara al registrar entrada o salida{x}.':['Presence Shield · Scan with your camera when you clock in or out{x}.','Presence Shield · Escaneie com a câmera ao registrar entrada ou saída{x}.','Presence Shield · Scannez avec la caméra à l’arrivée et à la sortie{x}.'],
 'Podrás reanudar a las {x} (faltan {y} min). Tu empresa pide un descanso mínimo.':['You can resume at {x} ({y} min left). Your company requires a minimum break.','Você poderá retomar às {x} (faltam {y} min). Sua empresa exige um descanso mínimo.','Vous pourrez reprendre à {x} (encore {y} min). Votre entreprise impose une pause minimale.'],
 'Tu comida dura al menos {x} min: no podrás reanudar antes.':['Your lunch lasts at least {x} min: you can’t resume earlier.','Seu almoço dura pelo menos {x} min: não será possível retomar antes.','Votre repas dure au moins {x} min : vous ne pourrez pas reprendre avant.'],
 // Horario y actividad
 'Turno asignado':['Assigned shift','Turno atribuído','Service attribué'],
 'Actividad registrada':['Recorded activity','Atividade registrada','Activité enregistrée'],
 'Avance del horario asignado':['Progress through the assigned schedule','Andamento do horário atribuído','Avancement de l’horaire attribué'],
 'Inicio previsto':['Planned start','Início previsto','Début prévu'],
 'Fin previsto':['Planned end','Fim previsto','Fin prévue'],
 '{x}% del horario':['{x}% of the schedule','{x}% do horário','{x} % de l’horaire'],
 'Zona horaria: {x}.':['Time zone: {x}.','Fuso horário: {x}.','Fuseau horaire : {x}.'],
 'Horario local del dispositivo.':['Device local time.','Horário local do dispositivo.','Heure locale de l’appareil.'],
 'El avance del turno no equivale a horas trabajadas.':['Shift progress is not the same as hours worked.','O andamento do turno não equivale a horas trabalhadas.','L’avancement du service n’équivaut pas aux heures travaillées.'],
 'No hay un horario asignado o marcas disponibles para mostrar.':['There is no assigned schedule or records to show.','Não há horário atribuído nem registros para mostrar.','Aucun horaire attribué ni pointage à afficher.'],
 'Entrada registrada':['Clocked in','Entrada registrada','Arrivée enregistrée'],
 'Inicio de pausa':['Break started','Início da pausa','Début de pause'],
 'Jornada reanudada':['Work resumed','Jornada retomada','Reprise du travail'],
 'Salida registrada':['Clocked out','Saída registrada','Sortie enregistrée'],
 // Recuadros
 'Mi tiempo':['My time','Meu tempo','Mon temps'],
 'Tiempo pagable aproximado según el último cálculo del servidor.':['Approximate payable time from the latest server calculation.','Tempo remunerável aproximado conforme o último cálculo do servidor.','Temps payable approximatif selon le dernier calcul du serveur.'],
 'Tiempo neto de la sesión registrada.':['Net time of the recorded session.','Tempo líquido da sessão registrada.','Temps net de la session enregistrée.'],
 'Consultar mi historial':['View my history','Consultar meu histórico','Consulter mon historique'],
 'Mi semana':['My week','Minha semana','Ma semaine'],
 'Resumen semanal no disponible todavía.':['Weekly summary not available yet.','Resumo semanal ainda não disponível.','Résumé hebdomadaire pas encore disponible.'],
 'Horas calculadas hasta ayer frente a objetivo semanal':['Hours calculated through yesterday against the weekly target','Horas calculadas até ontem em relação à meta semanal','Heures calculées jusqu’à hier par rapport à l’objectif hebdomadaire'],
 'Objetivo semanal: {x} · {y}%':['Weekly target: {x} · {y}%','Meta semanal: {x} · {y}%','Objectif hebdomadaire : {x} · {y} %'],
 'Días anteriores de esta semana, sin sumar la jornada de hoy. Tiempo extra calculado: {x}.':['Previous days this week, not counting today. Calculated overtime: {x}.','Dias anteriores desta semana, sem somar a jornada de hoje. Hora extra calculada: {x}.','Jours précédents de cette semaine, hors aujourd’hui. Heures supplémentaires calculées : {x}.'],
 'Actividad de hoy':['Today’s activity','Atividade de hoje','Activité du jour'],
 'Último estado conocido.':['Latest known status.','Último estado conhecido.','Dernier état connu.'],
 'Último estado conocido · marcas pendientes de sincronización.':['Latest known status · records waiting to sync.','Último estado conhecido · registros aguardando sincronização.','Dernier état connu · pointages en attente de synchronisation.'],
 'Sin marcas de sesión activa para mostrar.':['No records from an active session to show.','Sem registros de sessão ativa para mostrar.','Aucun pointage de session active à afficher.'],
 'Ver registros de asistencia':['View attendance records','Ver registros de presença','Voir les pointages'],
 'Alertas de jornada':['Workday alerts','Alertas da jornada','Alertes de la journée'],
 'Sin alertas en el último estado recibido.':['No alerts in the latest status received.','Sem alertas no último estado recebido.','Aucune alerte dans le dernier état reçu.'],
 'Consultando avisos…':['Checking alerts…','Consultando avisos…','Consultation des alertes…'],
 'Protección habilitada':['Protection enabled','Proteção ativada','Protection activée'],
 'Al registrar tu entrada o salida se abre la cámara para escanear el QR de tu sucursal.':['When you clock in or out, the camera opens to scan your branch QR code.','Ao registrar entrada ou saída, a câmera abre para escanear o QR da sua unidade.','À l’arrivée et à la sortie, la caméra s’ouvre pour scanner le QR de votre site.'],
 'Solicitudes':['Requests','Solicitações','Demandes'],
 'Consulta el flujo de autorización y solicita tiempo extra antes de trabajarlo.':['See how approval works and request overtime before you work it.','Consulte o fluxo de autorização e solicite hora extra antes de trabalhar.','Consultez le circuit d’approbation et demandez les heures supplémentaires avant de les effectuer.'],
 'Gestionar horas extra':['Manage overtime','Gerenciar horas extras','Gérer les heures supplémentaires'],
 'Nara · orientación':['Nara · guidance','Nara · orientação','Nara · conseils'],
 'Revisa los avisos de tu jornada y consulta a tu responsable si necesitas aclararlos.':['Review your workday alerts and ask your manager if anything is unclear.','Revise os avisos da sua jornada e fale com seu responsável se precisar esclarecê-los.','Consultez les alertes de votre journée et demandez des précisions à votre responsable si besoin.'],
 'Al recuperar la conexión, tus marcas pendientes se sincronizarán.':['Your pending records will sync when you’re back online.','Ao recuperar a conexão, seus registros pendentes serão sincronizados.','Vos pointages en attente seront synchronisés au retour de la connexion.'],
 'Consulta las reglas de descanso y horario asignadas por tu empresa.':['See the break and schedule rules set by your company.','Consulte as regras de descanso e horário definidas pela sua empresa.','Consultez les règles de pause et d’horaire définies par votre entreprise.'],
 'Guía de asistencia':['Attendance guide','Guia de presença','Guide de présence'],
 'Mi asistencia':['My attendance','Minha presença','Ma présence'],
 'Mi equipo':['My team','Minha equipe','Mon équipe'],
 'Descansos':['Breaks','Descansos','Pauses'],
 'Pausa en curso; el total muestra descansos ya finalizados.':['Break in progress; the total shows breaks already finished.','Pausa em andamento; o total mostra descansos já encerrados.','Pause en cours ; le total indique les pauses déjà terminées.'],
 'Descansos finalizados de la sesión.':['Finished breaks in this session.','Descansos encerrados da sessão.','Pauses terminées de la session.'],
 'Mis registros':['My records','Meus registros','Mes pointages'],
 'Revisa tus entradas, salidas y descansos.':['Review your clock-ins, clock-outs and breaks.','Revise suas entradas, saídas e descansos.','Consultez vos arrivées, sorties et pauses.'],
 'Consultar mis jornadas':['View my workdays','Consultar minhas jornadas','Consulter mes journées'],
 'Mis jornadas':['My workdays','Minhas jornadas','Mes journées'],
 // Página de asistencia
 'Checada':['Time clock','Registro de ponto','Pointage'],
 'Turno: {x} – {y}':['Shift: {x} – {y}','Turno: {x} – {y}','Service : {x} – {y}'],
 'Llevas {x} h {y} min pagables hoy.':['You have {x} h {y} min of payable time today.','Você tem {x} h {y} min remuneráveis hoje.','Vous avez {x} h {y} min payables aujourd’hui.'],
 'Iniciar comida':['Start lunch','Iniciar almoço','Commencer le repas'],
 'Descanso pagado':['Paid break','Descanso remunerado','Pause payée'],
 'Regresar a trabajar':['Back to work','Voltar ao trabalho','Reprendre le travail'],
 // Confirmar salida
 'Confirmar Clock Out':['Confirm clock-out','Confirmar saída','Confirmer la sortie'],
 'Antes de salir':['Before you leave','Antes de sair','Avant de partir'],
 'Tomé mis descansos':['I took my breaks','Fiz meus descansos','J’ai pris mes pauses'],
 'Pude tomar todos mis descansos':['I was able to take all my breaks','Pude fazer todos os meus descansos','J’ai pu prendre toutes mes pauses'],
 'Tuve un incidente':['I had an incident','Tive um incidente','J’ai eu un incident'],
 'Tuve un accidente o incidente':['I had an accident or incident','Tive um acidente ou incidente','J’ai eu un accident ou un incident'],
 'Trabajé tiempo sin registrar':['I worked time that wasn’t recorded','Trabalhei tempo sem registrar','J’ai travaillé sans pointer'],
 'Nota':['Note','Nota','Note'],
 'Comentario':['Comment','Comentário','Commentaire'],
 'Confirmar salida':['Confirm clock-out','Confirmar saída','Confirmer la sortie'],
 'Cancelar':['Cancel','Cancelar','Annuler'],
 'RR. HH. recibirá una alerta para revisar la jornada.':['HR will get an alert to review this workday.','O RH receberá um alerta para revisar a jornada.','Les RH recevront une alerte pour examiner la journée.'],
 'RR. HH. recibirá un aviso prioritario para revisar tu jornada.':['HR will get a priority alert to review your workday.','O RH receberá um aviso prioritário para revisar sua jornada.','Les RH recevront une alerte prioritaire pour examiner votre journée.'],
 // Marcas sin conexión
 'Sin conexión: mostramos tu último estado conocido.':['You’re offline: showing your latest known status.','Sem conexão: mostramos seu último estado conhecido.','Hors connexion : voici votre dernier état connu.'],
 'Tu acceso a la empresa cambió. Las marcas siguen guardadas en este dispositivo; envíalas a Recursos Humanos desde «Recuperar marcas sin conexión» antes de borrar datos del navegador.':['Your access to the company changed. Your records are still saved on this device; send them to Human Resources from “Recover offline records” before you clear browser data.','Seu acesso à empresa mudou. Os registros continuam salvos neste dispositivo; envie-os ao RH em “Recuperar registros sem conexão” antes de apagar dados do navegador.','Votre accès à l’entreprise a changé. Les pointages restent enregistrés sur cet appareil ; envoyez-les aux RH depuis « Récupérer les pointages hors connexion » avant d’effacer les données du navigateur.'],
 '{x} Las marcas siguen pendientes en este dispositivo.':['{x} Your records are still pending on this device.','{x} Os registros continuam pendentes neste dispositivo.','{x} Les pointages restent en attente sur cet appareil.'],
 'No se pudo actualizar la cola de este dispositivo. Las marcas podrán reenviarse.':['The pending list on this device couldn’t be updated. The records may be sent again.','Não foi possível atualizar a fila deste dispositivo. Os registros poderão ser reenviados.','La file de cet appareil n’a pas pu être mise à jour. Les pointages pourront être renvoyés.'],
 'Algunas marcas siguen pendientes porque no se recibió confirmación.':['Some records are still pending because no confirmation was received.','Alguns registros continuam pendentes porque não houve confirmação.','Certains pointages restent en attente faute de confirmation.'],
 'Se sincronizó el lote; {x} marca(s) fueron rechazadas.':['The batch was synced; {x} record(s) were rejected.','O lote foi sincronizado; {x} registro(s) foram recusados.','Le lot a été synchronisé ; {x} pointage(s) refusé(s).'],
 '{x} entrada(s) provisional(es) sincronizadas. Están pendientes de revisión de RH.':['{x} provisional clock-in(s) synced. They are awaiting HR review.','{x} entrada(s) provisória(s) sincronizada(s). Aguardam revisão do RH.','{x} arrivée(s) provisoire(s) synchronisée(s), en attente d’examen par les RH.'],
 'Lote sincronizado. Quedan marcas pendientes.':['Batch synced. Some records are still pending.','Lote sincronizado. Restam registros pendentes.','Lot synchronisé. Il reste des pointages en attente.'],
 'Marcas sin conexión sincronizadas.':['Offline records synced.','Registros sem conexão sincronizados.','Pointages hors connexion synchronisés.'],
 'Tu marca quedó guardada en este dispositivo, pendiente de sincronizar.':['Your record was saved on this device and is waiting to sync.','Seu registro ficou salvo neste dispositivo, aguardando sincronização.','Votre pointage est enregistré sur cet appareil, en attente de synchronisation.'],
 'No se pudo guardar tu marca en este dispositivo. Vuelve a intentar con conexión.':['Your record couldn’t be saved on this device. Try again when you’re online.','Não foi possível salvar seu registro neste dispositivo. Tente novamente com conexão.','Votre pointage n’a pas pu être enregistré sur cet appareil. Réessayez une fois connecté.'],
 'Este dispositivo conserva marcas anteriores sin cuenta identificada. Solicita a Recursos Humanos que revise las marcas faltantes.':['This device holds earlier records with no identified account. Ask Human Resources to review the missing records.','Este dispositivo guarda registros anteriores sem conta identificada. Peça ao RH que revise os registros ausentes.','Cet appareil conserve d’anciens pointages sans compte identifié. Demandez aux RH d’examiner les pointages manquants.'],
 'Recuperar marcas sin conexión':['Recover offline records','Recuperar registros sem conexão','Récupérer les pointages hors connexion'],
 '{x} marca(s) guardadas sin conexión; se sincronizarán al volver.':['{x} record(s) saved offline; they’ll sync when you’re back online.','{x} registro(s) salvo(s) sem conexão; serão sincronizados ao voltar.','{x} pointage(s) enregistré(s) hors connexion ; synchronisation au retour.'],
 '{x} marca(s) pendientes de sincronizar.':['{x} record(s) waiting to sync.','{x} registro(s) aguardando sincronização.','{x} pointage(s) en attente de synchronisation.'],
 // Resultado de la marca
 'No se pudo confirmar si tu empresa pide QR. Revisa tu conexión y vuelve a intentarlo.':['We couldn’t confirm whether your company requires a QR code. Check your connection and try again.','Não foi possível confirmar se sua empresa exige QR. Verifique sua conexão e tente novamente.','Impossible de vérifier si votre entreprise exige un QR. Vérifiez votre connexion et réessayez.'],
 'Marca rechazada ({x}).':['Record rejected ({x}).','Registro recusado ({x}).','Pointage refusé ({x}).'],
 'Entrada registrada. RR. HH. debe revisar la presencia.':['Clocked in. HR needs to review your presence.','Entrada registrada. O RH deve revisar a presença.','Arrivée enregistrée. Les RH doivent vérifier la présence.'],
 'Salida registrada. RR. HH. debe revisar la presencia.':['Clocked out. HR needs to review your presence.','Saída registrada. O RH deve revisar a presença.','Sortie enregistrée. Les RH doivent vérifier la présence.'],
 'Presencia validada con GPS + QR. Marca registrada.':['Presence confirmed with GPS + QR. Record saved.','Presença validada com GPS + QR. Registro salvo.','Présence validée par GPS + QR. Pointage enregistré.'],
 'Marca registrada; quedó marcada para revisión.':['Record saved; it was flagged for review.','Registro salvo; ficou marcado para revisão.','Pointage enregistré ; il est signalé pour examen.'],
 'Marca registrada.':['Record saved.','Registro salvo.','Pointage enregistré.'],
 // Motivos de rechazo
 'Escanea el código QR vigente de tu oficina antes de registrar entrada o salida.':['Scan your office’s current QR code before you clock in or out.','Escaneie o QR vigente do seu escritório antes de registrar entrada ou saída.','Scannez le QR en cours de votre bureau avant de pointer.'],
 'El QR venció. Escanea el código actual de tu oficina.':['The QR code expired. Scan your office’s current code.','O QR expirou. Escaneie o código atual do seu escritório.','Le QR a expiré. Scannez le code actuel de votre bureau.'],
 'Este QR ya se utilizó para otro fichaje tuyo. Escanea uno nuevo.':['You already used this QR code for another record. Scan a new one.','Este QR já foi usado em outro registro seu. Escaneie um novo.','Ce QR a déjà servi pour un autre de vos pointages. Scannez-en un nouveau.'],
 'Activa la ubicación de tu teléfono para comprobar que estás en la oficina.':['Turn on your phone’s location to confirm you’re at the office.','Ative a localização do seu telefone para comprovar que você está no escritório.','Activez la localisation de votre téléphone pour confirmer que vous êtes au bureau.'],
 'No fue posible confirmar tu posición. Busca mejor señal de GPS.':['We couldn’t confirm your position. Find a better GPS signal.','Não foi possível confirmar sua posição. Procure um sinal de GPS melhor.','Impossible de confirmer votre position. Cherchez un meilleur signal GPS.'],
 'Tu ubicación está fuera del radio permitido de esta oficina.':['Your location is outside the allowed radius of this office.','Sua localização está fora do raio permitido deste escritório.','Votre position est hors du rayon autorisé de ce bureau.'],
 'La sucursal todavía no tiene un punto GPS autorizado.':['This branch doesn’t have an authorized GPS point yet.','A unidade ainda não tem um ponto de GPS autorizado.','Ce site n’a pas encore de point GPS autorisé.'],
 'Ese centro no está autorizado para tus fichajes. Escanea el QR de uno de tus centros autorizados.':['That site isn’t authorized for your records. Scan the QR code of one of your authorized sites.','Esse local não está autorizado para seus registros. Escaneie o QR de um dos seus locais autorizados.','Ce site n’est pas autorisé pour vos pointages. Scannez le QR de l’un de vos sites autorisés.'],
 'Ese centro todavía no tiene Presence Shield activo. Avisa a tu administrador.':['Presence Shield isn’t active at that site yet. Tell your administrator.','Esse local ainda não tem o Presence Shield ativo. Avise seu administrador.','Presence Shield n’est pas encore actif sur ce site. Prévenez votre administrateur.'],
 'Tu política de presencia no está configurada correctamente. Avisa a tu administrador.':['Your presence policy isn’t set up correctly. Tell your administrator.','Sua política de presença não está configurada corretamente. Avise seu administrador.','Votre politique de présence n’est pas correctement configurée. Prévenez votre administrateur.'],
 'Uno de tus centros autorizados ya no existe. Avisa a tu administrador.':['One of your authorized sites no longer exists. Tell your administrator.','Um dos seus locais autorizados não existe mais. Avise seu administrador.','L’un de vos sites autorisés n’existe plus. Prévenez votre administrateur.'],
 'No se pudo demostrar que la marca ocurrió sin conexión.':['We couldn’t verify that the record was made offline.','Não foi possível comprovar que o registro ocorreu sem conexão.','Impossible de prouver que le pointage a eu lieu hors connexion.'],
 'Aún es muy temprano para registrar tu entrada.':['It’s still too early to clock in.','Ainda é muito cedo para registrar sua entrada.','Il est encore trop tôt pour pointer votre arrivée.'],
 'No ha pasado el descanso mínimo desde tu última salida.':['The minimum rest period since your last clock-out hasn’t passed.','O descanso mínimo desde sua última saída ainda não passou.','Le repos minimum depuis votre dernière sortie n’est pas écoulé.'],
 'Todavía no se cumple el tiempo mínimo de tu descanso.':['Your minimum break time isn’t up yet.','O tempo mínimo do seu descanso ainda não foi cumprido.','La durée minimale de votre pause n’est pas encore écoulée.'],
 'Estás fuera de la zona autorizada.':['You’re outside the authorized area.','Você está fora da área autorizada.','Vous êtes hors de la zone autorisée.'],
 'Activa tu ubicación para registrar.':['Turn on your location to record this.','Ative sua localização para registrar.','Activez votre localisation pour pointer.'],
 'La precisión del GPS es muy baja; intenta al aire libre.':['GPS accuracy is too low; try outdoors.','A precisão do GPS está muito baixa; tente ao ar livre.','La précision du GPS est trop faible ; essayez en extérieur.'],
 'Se detectó una ubicación simulada.':['A simulated location was detected.','Foi detectada uma localização simulada.','Une localisation simulée a été détectée.'],
 'La verificación biométrica no coincide.':['The biometric check doesn’t match.','A verificação biométrica não coincide.','La vérification biométrique ne correspond pas.'],
 'Esa acción no corresponde a tu estado actual.':['That action doesn’t match your current status.','Essa ação não corresponde ao seu estado atual.','Cette action ne correspond pas à votre état actuel.'],
 'La hora de tu dispositivo está adelantada.':['Your device clock is ahead.','A hora do seu dispositivo está adiantada.','L’heure de votre appareil est en avance.'],
 'Conéctate a la red Wi-Fi autorizada.':['Connect to the authorized Wi-Fi network.','Conecte-se à rede Wi-Fi autorizada.','Connectez-vous au réseau Wi-Fi autorisé.'],
 'Tu red no está autorizada para registrar.':['Your network isn’t authorized for recording time.','Sua rede não está autorizada para registrar.','Votre réseau n’est pas autorisé pour pointer.'],
 'Cambió la cuenta activa. Vuelve a la cuenta que registró estas marcas.':['The active account changed. Go back to the account that made these records.','A conta ativa mudou. Volte à conta que fez estes registros.','Le compte actif a changé. Revenez au compte qui a effectué ces pointages.'],
 'Demasiados intentos. Espera unos minutos.':['Too many attempts. Wait a few minutes.','Muitas tentativas. Aguarde alguns minutos.','Trop de tentatives. Patientez quelques minutes.'],
 'Tu empresa no tiene activo el control de asistencia.':['Your company doesn’t have attendance tracking turned on.','Sua empresa não tem o controle de presença ativo.','Le suivi des présences n’est pas activé dans votre entreprise.'],
 'No tienes ficha de empleado.':['You don’t have an employee record.','Você não tem ficha de funcionário.','Vous n’avez pas de fiche employé.'],
 'No tienes permiso para esta acción.':['You don’t have permission for this action.','Você não tem permissão para esta ação.','Vous n’avez pas l’autorisation pour cette action.'],
 'Ya hay una jornada abierta.':['There is already an open workday.','Já existe uma jornada aberta.','Une journée est déjà ouverte.'],
 'Se está registrando otra marca tuya en este momento. Reintentamos en unos segundos; no la repitas.':['Another of your records is being saved right now. We’ll retry in a few seconds; don’t repeat it.','Outro registro seu está sendo salvo agora. Tentaremos em alguns segundos; não repita.','Un autre de vos pointages est en cours. Nouvel essai dans quelques secondes ; ne le répétez pas.'],
 'No pudimos registrar la marca ahora. Intenta de nuevo en unos segundos.':['We couldn’t save the record right now. Try again in a few seconds.','Não foi possível salvar o registro agora. Tente novamente em alguns segundos.','Impossible d’enregistrer le pointage maintenant. Réessayez dans quelques secondes.'],
 'No fue posible verificar el contrato y el periodo. No se guardaron marcas.':['We couldn’t verify the contract and the period. No records were saved.','Não foi possível verificar o contrato e o período. Nenhum registro foi salvo.','Impossible de vérifier le contrat et la période. Aucun pointage enregistré.'],
 'Ese fichaje corresponde a un día fuera de tu contrato. Consulta con Recursos Humanos.':['That record is for a day outside your contract. Check with Human Resources.','Esse registro corresponde a um dia fora do seu contrato. Consulte o RH.','Ce pointage concerne un jour hors de votre contrat. Consultez les RH.'],
 'El periodo está cerrado y su historial no puede editarse directamente.':['The period is closed and its history can’t be edited directly.','O período está fechado e seu histórico não pode ser editado diretamente.','La période est clôturée et son historique ne peut pas être modifié directement.'],
 'La política de asistencia tiene un error; avisa a tu administrador.':['The attendance policy has an error; tell your administrator.','A política de presença tem um erro; avise seu administrador.','La politique de présence contient une erreur ; prévenez votre administrateur.'],
 'No se pudo completar. Intenta de nuevo.':['That didn’t go through. Try again.','Não foi possível concluir. Tente novamente.','L’opération n’a pas abouti. Réessayez.'],
 // Plan gratuito
 'Ya tienes una jornada abierta.':['You already have an open workday.','Você já tem uma jornada aberta.','Vous avez déjà une journée ouverte.'],
 'No existe una jornada abierta.':['There is no open workday.','Não existe uma jornada aberta.','Aucune journée n’est ouverte.'],
 'Ya estás en una pausa.':['You’re already on a break.','Você já está em uma pausa.','Vous êtes déjà en pause.'],
 'No hay pausa activa.':['There is no active break.','Não há pausa ativa.','Aucune pause en cours.'],
 'Esta empresa dejó el plan Free: utiliza la asistencia empresarial.':['This company left the Free plan: use the company attendance module.','Esta empresa deixou o plano Free: use a presença empresarial.','Cette entreprise a quitté l’offre Free : utilisez le module de présence de l’entreprise.'],
 'No tienes permisos para marcar esta jornada.':['You don’t have permission to record this workday.','Você não tem permissão para registrar esta jornada.','Vous n’avez pas l’autorisation de pointer cette journée.'],
 'La operación ya fue registrada. Actualiza la pantalla.':['This was already recorded. Refresh the screen.','A operação já foi registrada. Atualize a tela.','L’opération est déjà enregistrée. Actualisez l’écran.'],
 'No pudimos guardar la marca. Revisa tu conexión.':['We couldn’t save the record. Check your connection.','Não foi possível salvar o registro. Verifique sua conexão.','Impossible d’enregistrer le pointage. Vérifiez votre connexion.'],
 'La marca no pudo guardarse. Comprueba tu jornada y vuelve a intentarlo.':['The record couldn’t be saved. Check your workday and try again.','O registro não pôde ser salvo. Confira sua jornada e tente novamente.','Le pointage n’a pas pu être enregistré. Vérifiez votre journée et réessayez.'],
 'Entrada guardada.':['Clock-in saved.','Entrada salva.','Arrivée enregistrée.'],
 'Salida guardada.':['Clock-out saved.','Saída salva.','Sortie enregistrée.'],
 'Pausa iniciada.':['Break started.','Pausa iniciada.','Pause commencée.'],
 'Descanso terminado. Jornada reanudada.':['Break finished. Work resumed.','Descanso encerrado. Jornada retomada.','Pause terminée. Travail repris.'],
 'Sin conexión. No se guardó una marca offline; revisa tu conexión antes de intentarlo.':['You’re offline. No offline record was saved; check your connection before you try again.','Sem conexão. Nenhum registro offline foi salvo; verifique sua conexão antes de tentar.','Hors connexion. Aucun pointage n’a été enregistré ; vérifiez votre connexion avant de réessayer.'],
 // Avisos cuando no hay reloj
 'Tu contador aparecerá aquí al habilitar el registro de jornada para tu cuenta y empresa. No se mostrarán horas simuladas.':['Your timer will appear here once time tracking is enabled for your account and company. No simulated hours are shown.','Seu contador aparecerá aqui quando o registro de jornada for habilitado para sua conta e empresa. Não serão mostradas horas simuladas.','Votre compteur apparaîtra ici dès que le suivi du temps sera activé pour votre compte et votre entreprise. Aucune heure simulée n’est affichée.'],
 'Asistencia solo consulta':['View-only attendance','Presença somente consulta','Présence en consultation seule'],
 'Time Tracking · Solo consulta':['Time Tracking · View only','Time Tracking · Somente consulta','Time Tracking · Consultation seule'],
 'Tu administrador desactivó el registro y las modificaciones. Puedes revisar tu historial.':['Your administrator turned off recording and changes. You can review your history.','Seu administrador desativou o registro e as alterações. Você pode revisar seu histórico.','Votre administrateur a désactivé le pointage et les modifications. Vous pouvez consulter votre historique.'],
 'Ver asistencia':['View attendance','Ver presença','Voir la présence'],
 'Activar Time Tracking':['Activate Time Tracking','Ativar Time Tracking','Activer Time Tracking'],
 'Tienes acceso al módulo de asistencia, pero todavía necesitas una ficha de empleado activa para registrar tus marcas.':['You have access to the attendance module, but you still need an active employee record to clock in.','Você tem acesso ao módulo de presença, mas ainda precisa de uma ficha de funcionário ativa para registrar.','Vous avez accès au module de présence, mais il vous faut encore une fiche employé active pour pointer.'],
 'Configurar mi ficha de empleado':['Set up my employee record','Configurar minha ficha de funcionário','Configurer ma fiche employé'],
 // Cámara de presencia
 'Abriendo la cámara…':['Opening the camera…','Abrindo a câmera…','Ouverture de la caméra…'],
 'No diste permiso para usar la cámara. Actívalo en los ajustes del navegador para este sitio e inténtalo de nuevo.':['You didn’t allow camera access. Turn it on in your browser settings for this site and try again.','Você não permitiu o uso da câmera. Ative-o nas configurações do navegador para este site e tente novamente.','Vous n’avez pas autorisé la caméra. Activez-la dans les réglages du navigateur pour ce site et réessayez.'],
 'Este dispositivo no tiene una cámara disponible. Checa desde un teléfono.':['This device has no camera available. Clock in from a phone.','Este dispositivo não tem uma câmera disponível. Registre pelo telefone.','Aucune caméra disponible sur cet appareil. Pointez depuis un téléphone.'],
 'Otra aplicación está usando la cámara. Ciérrala e inténtalo de nuevo.':['Another app is using the camera. Close it and try again.','Outro aplicativo está usando a câmera. Feche-o e tente novamente.','Une autre application utilise la caméra. Fermez-la et réessayez.'],
 'No se pudo abrir la cámara. Inténtalo de nuevo.':['The camera couldn’t be opened. Try again.','Não foi possível abrir a câmera. Tente novamente.','Impossible d’ouvrir la caméra. Réessayez.'],
 'Este navegador no permite usar la cámara. Abre Garciloga en Chrome o Safari desde tu teléfono.':['This browser can’t use the camera. Open Garciloga in Chrome or Safari on your phone.','Este navegador não permite usar a câmera. Abra o Garciloga no Chrome ou Safari do seu telefone.','Ce navigateur ne permet pas d’utiliser la caméra. Ouvrez Garciloga dans Chrome ou Safari sur votre téléphone.'],
 'No se pudo cargar el lector de QR. Revisa tu conexión e inténtalo de nuevo.':['The QR reader couldn’t be loaded. Check your connection and try again.','Não foi possível carregar o leitor de QR. Verifique sua conexão e tente novamente.','Impossible de charger le lecteur de QR. Vérifiez votre connexion et réessayez.'],
 'Apunta al QR de la pantalla de tu sucursal.':['Point at the QR code on your branch screen.','Aponte para o QR na tela da sua unidade.','Visez le QR affiché sur l’écran de votre site.'],
 'Ese QR no es de presencia. Escanea el que muestra la pantalla de tu sucursal.':['That isn’t a presence QR code. Scan the one on your branch screen.','Esse QR não é de presença. Escaneie o que aparece na tela da sua unidade.','Ce QR n’est pas un QR de présence. Scannez celui de l’écran de votre site.'],
 'No se pudo leer el QR. Inténtalo de nuevo.':['The QR code couldn’t be read. Try again.','Não foi possível ler o QR. Tente novamente.','Impossible de lire le QR. Réessayez.'],
 'Escanea para registrar tu entrada':['Scan to clock in','Escaneie para registrar sua entrada','Scannez pour pointer votre arrivée'],
 'Escanea para registrar tu salida':['Scan to clock out','Escaneie para registrar sua saída','Scannez pour pointer votre sortie'],
 'Vista de la cámara':['Camera view','Visão da câmera','Vue de la caméra'],
 'Intentar de nuevo':['Try again','Tentar novamente','Réessayer'],
 'Registrar salida sin QR':['Clock out without QR','Registrar saída sem QR','Pointer la sortie sans QR'],
 'Sin QR, tu salida queda registrada y RR. HH. la revisa.':['Without a QR code, your clock-out is saved and HR reviews it.','Sem QR, sua saída fica registrada e o RH a revisa.','Sans QR, votre sortie est enregistrée et les RH l’examinent.'],
 // Alertas que calcula el servidor (lib/time-tracking/proactive.ts)
 'Podrás registrar tu entrada a partir de {x}.':['You can clock in from {x}.','Você poderá registrar sua entrada a partir de {x}.','Vous pourrez pointer votre arrivée à partir de {x}.'],
 'Llevas {x} minutos de retraso respecto a tu turno.':['You’re {x} min late for your shift.','Você está {x} min atrasado em relação ao seu turno.','Vous avez {x} min de retard sur votre service.'],
 'Te quedan {x} minutos para iniciar tu descanso obligatorio ({y}).':['You have {x} min left to start your required break ({y}).','Faltam {x} min para iniciar seu descanso obrigatório ({y}).','Il vous reste {x} min pour commencer votre pause obligatoire ({y}).'],
 'Se venció la ventana de tu descanso obligatorio ({x}).':['The window for your required break has passed ({x}).','O prazo do seu descanso obrigatório venceu ({x}).','Le délai de votre pause obligatoire est dépassé ({x}).'],
 'Tu turno se cerrará automáticamente en {x} minutos.':['Your shift will close automatically in {x} min.','Seu turno será encerrado automaticamente em {x} min.','Votre service sera clôturé automatiquement dans {x} min.'],
 'Tu turno termina en {x} minutos.':['Your shift ends in {x} min.','Seu turno termina em {x} min.','Votre service se termine dans {x} min.'],
 'Estás fuera de tu horario: el tiempo extra requiere preaprobación.':['You’re outside your schedule: overtime needs prior approval.','Você está fora do seu horário: a hora extra exige aprovação prévia.','Vous êtes hors de votre horaire : les heures supplémentaires exigent une approbation préalable.'],
 'Te quedan {x} minutos de tiempo extra doble esta semana; después se paga triple.':['You have {x} min of double-pay overtime left this week; after that it’s paid triple.','Restam {x} min de hora extra em dobro nesta semana; depois é paga em triplo.','Il vous reste {x} min d’heures supplémentaires payées double cette semaine ; ensuite, elles sont payées triple.'],
 'Podrás regresar de tu descanso en {x} minutos.':['You can return from your break in {x} min.','Você poderá voltar do descanso em {x} min.','Vous pourrez revenir de pause dans {x} min.'],
 'Tu descanso supera el máximo de {x} minutos.':['Your break is over the {x} min maximum.','Seu descanso passa do máximo de {x} min.','Votre pause dépasse le maximum de {x} min.'],
};
export const COLUMN:Record<string,0|1|2|undefined>={en:0,pt:1,fr:2};
export const fill=(text:string,params?:Params)=>params?text.replace(/\{([xy])\}/g,(whole,key:'x'|'y')=>params[key]===undefined?whole:String(params[key])):text;
const translators=new Map<string,ClockText>();
/** La misma función para el mismo idioma: puede usarse en dependencias de efectos. */
export function clockPanelText(locale:string):ClockText{
 let found=translators.get(locale);
 if(!found){
  const column=COLUMN[locale];
  found=(value,params)=>fill(column===undefined?value:CLOCK_PANEL_COPY[value]?.[column]??value,params);
  translators.set(locale,found);
 }
 return found;
}

const TIME_LOCALE:Record<string,string|undefined>={en:'en-US',pt:'pt-BR',fr:'fr-FR'};
export const clockTimeLocale=(locale:string)=>TIME_LOCALE[locale]??'es-MX';

const escape=(text:string)=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const ALERTS=Object.keys(CLOCK_PANEL_COPY).slice(Object.keys(CLOCK_PANEL_COPY).indexOf('Podrás registrar tu entrada a partir de {x}.'))
 .map(key=>({key,match:new RegExp('^'+escape(key).replace('\\{x\\}','(?<x>.+?)').replace('\\{y\\}','(?<y>.+?)')+'$')}));
/** Alerta del servidor en el idioma de la persona; las fechas ISO se muestran como hora local. */
export function clockAlertText(locale:string,message:string,timezone?:string):string{
 for(const {key,match} of ALERTS){
  const found=match.exec(message);
  if(!found)continue;
  const {x,y}=found.groups??{};
  const at=x&&/^\d{4}-\d\d-\d\dT/.test(x)?Date.parse(x):NaN;
  const shown=Number.isFinite(at)?new Date(at).toLocaleString(clockTimeLocale(locale),{weekday:'short',hour:'numeric',minute:'2-digit',timeZone:timezone}):x;
  return clockPanelText(locale)(key,{x:shown,y});
 }
 return message;
}
