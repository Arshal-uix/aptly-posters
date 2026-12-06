import { config } from './config.js';

const specLine = specs => specs.join(', ');

/** WhatsApp caption (uses *bold*). One caption per clinic, covering all its doctors. */
export function buildCaption(c) {
  const lines = [`🩺 *${c.clinic}* — Doctors available today (${c.dateLabel})`, ''];
  for (const d of c.doctors) {
    const spec = specLine(d.specialties);
    lines.push(`• *${d.name}*${spec ? ` — ${spec}` : ''}`);
    lines.push(`   🕘 ${d.sessions.map(s => s.label).join(', ')}`);
  }
  lines.push('', config.captionCta, c.link);
  return lines.join('\n');
}
