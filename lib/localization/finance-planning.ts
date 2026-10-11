// Server-only financial planning copy in all four supported locales.
const copy={
 es:{
 title:'Proyecciones y vencimientos',subtitle:'Cuentas por cobrar y pagar, pagos parciales y escenarios de caja basados solo en datos ingresados.',back:'Volver a finanzas',heading:'Control de cobros y pagos',
 receivable:'Por cobrar',payable:'Por pagar',collected:'Cobrado y registrado',paid:'Pagado y registrado',overdueIn:'Cobros vencidos',overdueOut:'Pagos vencidos',overdueCount:'Obligaciones vencidas',soon:'Vencen en 7 días',open:'Obligaciones abiertas',
 forecast:'Proyección 30 / 60 / 90 días',horizon:'Horizonte',optimistic:'Cobros al 100%',prudent:'Cobros al 80%',stress:'Cobros al 60%',incoming:'Cobros pendientes previstos',outgoing:'Pagos pendientes previstos',caution:'Son escenarios con vencimientos ingresados manualmente, no previsiones de ventas, bancos, impuestos ni saldo efectivo.',recommend:'Sugerencias y decisiones',review:'Próxima fecha sugerida de revisión (no ajuste de precio previsto):',
 collection:'Priorizar cobranza',collectionWhy:'Hay cobros vencidos; confirmar los pagos y hacer seguimiento de facturas antes de elevar gastos.',
 liquidity:'Revisar gastos y liquidez',liquidityWhy:'Los pagos pendientes superan los cobros por recibir. Revisar costos y calendario antes de ampliar compromisos.',
 monitor:'No cambiar precios sin evidencia',monitorWhy:'Se requiere histórico suficiente de margen, adquisición, retención, cancelación y costos por usuario para proponer subidas o bajadas de tarifas.',
 advice:'No se recomiendan fechas de aumento o reducción de precios sin datos comerciales y validación humana. Una revisión mensual es una fecha de análisis, no una predicción.',
 newTitle:'Registrar compromiso financiero',type:'Movimiento',client:'Cobro a cliente',supplier:'Pago a proveedor',counterparty:'Contraparte',description:'Concepto',amount:'Total comprometido en MXN',dueDate:'Vencimiento',create:'Crear obligación',
 list:'Compromisos registrados',state:'Estado',due:'Vence',total:'Total',applied:'Pagado / cobrado',remaining:'Pendiente',completed:'Liquidado',cancelled:'Anulado',overdue:'Vencido',partial:'Parcial',pending:'Pendiente',
 payment:'Registrar cobro o pago',paymentValue:'Monto recibido / desembolsado',paymentDate:'Fecha real informada',paymentAction:'Registrar movimiento',manual:'Los importes son declaraciones manuales del operador y deben conciliarse con banco, Stripe y CFDI.',limit:'Se muestran hasta 500 operaciones. Los importes del tablero serán parciales si se supera ese límite.',updated:'Registro realizado: verificar contra un comprobante.',empty:'Sin compromisos registrados.',noSuggestions:'Sin suficientes datos para una recomendación comercial concluyente.'
 },
 en:{
 title:'Forecasts and due dates',subtitle:'Receivables, payables, partial payments and cash scenarios based only on entered data.',back:'Back to finance',heading:'Receivables and payables',
 receivable:'Receivables',payable:'Payables',collected:'Recorded collections',paid:'Recorded payments',overdueIn:'Overdue collections',overdueOut:'Overdue payments',overdueCount:'Overdue obligations',soon:'Due within 7 days',open:'Open obligations',
 forecast:'30 / 60 / 90 day forecasts',horizon:'Horizon',optimistic:'100% collections',prudent:'80% collections',stress:'60% collections',incoming:'Scheduled receivables',outgoing:'Scheduled payables',caution:'These scenarios use manually entered due dates, not future sales, bank balances or tax liabilities.',recommend:'Recommendations and decisions',review:'Next suggested review date (not a forecast price adjustment):',
 collection:'Prioritize collections',collectionWhy:'Receivables are overdue. Confirm payments and follow up on invoices before increasing expenses.',
 liquidity:'Review spending and liquidity',liquidityWhy:'Outstanding payables exceed receivables. Review spending and due dates before expanding commitments.',
 monitor:'Do not change prices without evidence',monitorWhy:'Historical margin, acquisition, retention, churn and cost per user are required before proposing price changes.',
 advice:'Do not forecast price increase or decrease dates without business data and human review. The monthly date marks analysis, not a predicted price change.',
 newTitle:'Record financial obligation',type:'Transaction',client:'Customer receivable',supplier:'Supplier payable',counterparty:'Counterparty',description:'Description',amount:'Committed total (MXN)',dueDate:'Due date',create:'Record obligation',
 list:'Recorded obligations',state:'Status',due:'Due',total:'Total',applied:'Collected / paid',remaining:'Remaining',completed:'Settled',cancelled:'Cancelled',overdue:'Overdue',partial:'Partial',pending:'Pending',
 payment:'Record collection or payment',paymentValue:'Amount received / paid',paymentDate:'Reported actual date',paymentAction:'Record transaction',manual:'Values are operator-reported and must be reconciled against bank, Stripe and CFDI.',limit:'Only 500 obligations are displayed; totals may be incomplete above that limit.',updated:'Record saved; verify supporting evidence.',empty:'No obligations recorded.',noSuggestions:'Not enough data for conclusive commercial advice.'
 },
 pt:{
 title:'Projeções e vencimentos',subtitle:'Contas a receber e pagar, pagamentos parciais e cenários de caixa baseados apenas nos registros.',back:'Voltar às finanças',heading:'Controle de recebimentos e pagamentos',
 receivable:'A receber',payable:'A pagar',collected:'Recebido e registrado',paid:'Pago e registrado',overdueIn:'Recebimentos vencidos',overdueOut:'Pagamentos vencidos',overdueCount:'Compromissos vencidos',soon:'Vencem em 7 dias',open:'Compromissos em aberto',
 forecast:'Projeção em 30 / 60 / 90 dias',horizon:'Prazo',optimistic:'Recebimentos 100%',prudent:'Recebimentos 80%',stress:'Recebimentos 60%',incoming:'Valores previstos a receber',outgoing:'Valores previstos a pagar',caution:'Cenários de vencimentos inseridos manualmente; não incluem novas vendas, saldo bancário ou impostos.',recommend:'Sugestões e decisões',review:'Próxima revisão sugerida (não previsão de reajuste):',
 collection:'Priorizar cobranças',collectionWhy:'Existem recebimentos atrasados. Confirmar pagamentos e acompanhar faturas antes de elevar gastos.',
 liquidity:'Revisar despesas e liquidez',liquidityWhy:'Contas a pagar superam contas a receber. Revisar despesas e prazos antes de assumir novos compromissos.',
 monitor:'Não alterar preços sem evidências',monitorWhy:'São necessários dados históricos de margem, aquisição, retenção, cancelamentos e custo por usuário para sugerir preços.',
 advice:'Não prever datas de aumento ou redução sem dados comerciais e revisão humana. A data mensal indica análise, não reajuste previsto.',
 newTitle:'Registrar compromisso financeiro',type:'Operação',client:'Receber de cliente',supplier:'Pagar fornecedor',counterparty:'Contraparte',description:'Descrição',amount:'Valor total (MXN)',dueDate:'Vencimento',create:'Criar compromisso',
 list:'Compromissos registrados',state:'Status',due:'Vence',total:'Total',applied:'Recebido / pago',remaining:'Pendente',completed:'Liquidado',cancelled:'Cancelado',overdue:'Vencido',partial:'Parcial',pending:'Pendente',
 payment:'Registrar recebimento ou pagamento',paymentValue:'Valor recebido / pago',paymentDate:'Data real informada',paymentAction:'Registrar operação',manual:'Valores são registros manuais e devem ser conciliados com banco, Stripe e CFDI.',limit:'Apenas 500 operações são mostradas; totais podem ser parciais.',updated:'Registro salvo; verifique o comprovante.',empty:'Nenhum compromisso registrado.',noSuggestions:'Dados insuficientes para uma recomendação comercial conclusiva.'
 },
 fr:{
 title:'Prévisions et échéances',subtitle:'Créances, dettes, paiements partiels et scénarios de trésorerie basés uniquement sur les données saisies.',back:'Retour aux finances',heading:'Créances et dettes',
 receivable:'À encaisser',payable:'À payer',collected:'Encaissements enregistrés',paid:'Paiements enregistrés',overdueIn:'Encaissements en retard',overdueOut:'Paiements en retard',overdueCount:'Engagements échus',soon:'Échéance dans 7 jours',open:'Engagements ouverts',
 forecast:'Prévisions à 30 / 60 / 90 jours',horizon:'Horizon',optimistic:'Encaissements à 100 %',prudent:'Encaissements à 80 %',stress:'Encaissements à 60 %',incoming:'Encaissements prévus',outgoing:'Paiements prévus',caution:'Scénarios basés sur les échéances manuelles ; pas sur les ventes futures, soldes bancaires ni impôts.',recommend:'Recommandations et décisions',review:'Prochaine date de révision suggérée (pas une hausse prévue) :',
 collection:'Prioriser les encaissements',collectionWhy:'Des créances sont échues. Vérifier les paiements et relancer les factures avant d’accroître les dépenses.',
 liquidity:'Réviser dépenses et trésorerie',liquidityWhy:'Les dettes à payer dépassent les encaissements attendus. Réviser les dépenses et échéances.',
 monitor:'Ne pas modifier les prix sans preuves',monitorWhy:'Il faut des historiques de marges, acquisition, fidélisation, résiliations et coûts par client pour proposer de nouveaux prix.',
 advice:'Ne pas prévoir de date de hausse ou baisse sans données commerciales et revue humaine. La date mensuelle est une révision, pas une prédiction.',
 newTitle:'Enregistrer un engagement',type:'Opération',client:'Créance client',supplier:'Dette fournisseur',counterparty:'Contrepartie',description:'Description',amount:'Montant total (MXN)',dueDate:'Échéance',create:'Enregistrer',
 list:'Engagements enregistrés',state:'Statut',due:'Échéance',total:'Total',applied:'Encaissé / payé',remaining:'Reste',completed:'Réglé',cancelled:'Annulé',overdue:'En retard',partial:'Partiel',pending:'En attente',
 payment:'Enregistrer un encaissement ou paiement',paymentValue:'Montant reçu / payé',paymentDate:'Date réelle indiquée',paymentAction:'Enregistrer l’opération',manual:'Les montants sont saisis manuellement et doivent être rapprochés des banques, de Stripe et des CFDI.',limit:'Seuls 500 engagements sont affichés ; les totaux peuvent être incomplets.',updated:'Enregistrement effectué ; vérifier les justificatifs.',empty:'Aucun engagement enregistré.',noSuggestions:'Données insuffisantes pour une recommandation commerciale fiable.'
 }
} as const;
export function forecastCopy(locale:string) {return copy[(locale in copy?locale:'es') as keyof typeof copy]}
