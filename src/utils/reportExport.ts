import type { Incident, IncidentLog, Squad } from '../types/asu';
import { formatDuration, ROLE_LABELS, SCBA_SPECS, STATUS_LABELS } from './scbaPhysics';

export function buildDiscordReport(
  incident: Incident,
  squads: Squad[],
  logs: IncidentLog[]
): string {
  const lines: string[] = [];
  lines.push(`**ATEMSCHUTZÜBERWACHUNG (ASÜ) · EINSATZPROTOKOLL**`);
  lines.push(`**Einsatznummer:** ${incident.incidentNumber}`);
  lines.push(`**Stichwort:** ${incident.keyword}`);
  lines.push(`**Einsatzort:** ${incident.location}`);
  lines.push(`**ASÜ-Leiter:** ${incident.supervisor} · **Funkkanal:** ${incident.radioChannel}`);
  lines.push(
    `**Zeitraum:** ${new Date(incident.startedAtIso).toLocaleString('de-DE')} bis ${
      incident.endedAtIso ? new Date(incident.endedAtIso).toLocaleString('de-DE') : 'Laufend'
    }`
  );
  if (incident.maydayOccurred) {
    lines.push(`**ATEMSCHUTZNOTFALL (MAYDAY):** Ja — Siehe Einsatzverlauf`);
  }
  lines.push('');
  lines.push(`**Eingesetzte Trupps (${squads.length}):**`);

  for (const sq of squads) {
    const spec = SCBA_SPECS[sq.scbaType] || SCBA_SPECS['300_6L'];
    const dur =
      sq.startTimeMs > 0
        ? formatDuration((sq.endTimeMs > 0 ? sq.endTimeMs : Date.now()) - sq.startTimeMs)
        : '00:00';
    const memberSummary = sq.members
      .map((m) => `${m.roleLabel} ${m.name} (${m.startBar}→${m.lastBar} bar)`)
      .join(' | ');
    lines.push(
      `- **${sq.callsign}** (${ROLE_LABELS[sq.role]}) · ${spec.shortLabel} · Status: ${STATUS_LABELS[sq.status]} · Dauer: ${dur}`
    );
    lines.push(`  Besatzung: ${memberSummary}`);
    if (sq.lastKnownLocation) {
      lines.push(`  Letzter Standort: ${sq.lastKnownLocation}`);
    }
  }

  if (incident.notes.trim()) {
    lines.push('');
    lines.push(`**Abschlussbemerkung:** ${incident.notes.trim()}`);
  }

  lines.push('');
  lines.push(`**Einsatz-Logbuch (Auszug):**`);
  const ordered = [...logs].reverse();
  for (const entry of ordered.slice(0, 40)) {
    const timeStr = new Date(entry.timestampIso).toLocaleTimeString('de-DE');
    const prefix = entry.squadCallsign ? `[${entry.squadCallsign}] ` : '';
    lines.push(`\`${timeStr}\` (${entry.elapsedLabel}) ${prefix}${entry.message}`);
  }

  return lines.join('\n');
}
