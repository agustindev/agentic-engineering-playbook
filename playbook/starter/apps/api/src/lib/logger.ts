/**
 * The API's JSON logger (guidelines, section 11.5): one JSON line per event, which Workers Logs indexes by field.
 * Never log secrets, tokens, passwords or request bodies (section 7.3).
 *
 * @example log.warn('rate_limit_no_binding', { path: c.req.path, request_id: c.get('requestId') })
 */
type Level = 'debug' | 'info' | 'warn' | 'error'
type Fields = Record<string, unknown>

function write(level: Level, msg: string, fields: Fields = {}) {
  const line = JSON.stringify({ level, msg, time: new Date().toISOString(), ...fields })
  if (level === 'error') console.error(line)
  else if (level === 'warn') console.warn(line)
  else console.log(line)
}

export const log = {
  debug: (msg: string, fields?: Fields) => write('debug', msg, fields),
  info: (msg: string, fields?: Fields) => write('info', msg, fields),
  warn: (msg: string, fields?: Fields) => write('warn', msg, fields),
  error: (msg: string, fields?: Fields) => write('error', msg, fields),
}
