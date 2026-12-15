/**
 * The team tools' server switch (config/capabilities), the same one the
 * server reads (oqupa/functions lib/ops-queues.js OPS_SWITCH). Off, every
 * queue call answers failed-precondition and the Equipo Oqupa tab is hidden.
 */
export const OPS_SWITCH = 'opsQueues'
