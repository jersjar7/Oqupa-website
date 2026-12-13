// LEAD-07 — the server switch that gates Visitas → Contactos (config/
// capabilities.switches.leads; ON only when literally true). The same switch
// the Cloud Functions read before answering lead.list.
export const LEADS_SWITCH = 'leads'
