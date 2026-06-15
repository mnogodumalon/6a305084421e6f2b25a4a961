import type { EnrichedBuchungsverwaltung, EnrichedKatzenerfassung } from '@/types/enriched';
import type { Buchungsverwaltung, Katzenerfassung, Kundenverwaltung, Zusatzleistungen } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resolveDisplay(url: unknown, map: Map<string, any>, ...fields: string[]): string {
  if (!url) return '';
  const id = extractRecordId(url);
  if (!id) return '';
  const r = map.get(id);
  if (!r) return '';
  return fields.map(f => String(r.fields[f] ?? '')).join(' ').trim();
}

interface KatzenerfassungMaps {
  kundenverwaltungMap: Map<string, Kundenverwaltung>;
}

export function enrichKatzenerfassung(
  katzenerfassung: Katzenerfassung[],
  maps: KatzenerfassungMaps
): EnrichedKatzenerfassung[] {
  return katzenerfassung.map(r => ({
    ...r,
    besitzerName: resolveDisplay(r.fields.besitzer, maps.kundenverwaltungMap, 'vorname', 'nachname'),
  }));
}

interface BuchungsverwaltungMaps {
  kundenverwaltungMap: Map<string, Kundenverwaltung>;
  katzenerfassungMap: Map<string, Katzenerfassung>;
  zusatzleistungenMap: Map<string, Zusatzleistungen>;
}

export function enrichBuchungsverwaltung(
  buchungsverwaltung: Buchungsverwaltung[],
  maps: BuchungsverwaltungMaps
): EnrichedBuchungsverwaltung[] {
  return buchungsverwaltung.map(r => ({
    ...r,
    kundeName: resolveDisplay(r.fields.kunde, maps.kundenverwaltungMap, 'vorname', 'nachname'),
    katzeName: resolveDisplay(r.fields.katze, maps.katzenerfassungMap, 'katzenname'),
    zusatzleistungenName: resolveDisplay(r.fields.zusatzleistungen, maps.zusatzleistungenMap, 'leistungsname'),
  }));
}
