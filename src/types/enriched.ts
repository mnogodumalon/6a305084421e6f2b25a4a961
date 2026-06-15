import type { Buchungsverwaltung, Katzenerfassung } from './app';

export type EnrichedKatzenerfassung = Katzenerfassung & {
  besitzerName: string;
};

export type EnrichedBuchungsverwaltung = Buchungsverwaltung & {
  kundeName: string;
  katzeName: string;
  zusatzleistungenName: string;
};
