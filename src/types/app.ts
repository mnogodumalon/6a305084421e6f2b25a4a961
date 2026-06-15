// AUTOMATICALLY GENERATED TYPES - DO NOT EDIT

export type LookupValue = { key: string; label: string };
export type GeoLocation = { lat: number; long: number; info?: string };

export interface Kundenverwaltung {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    vorname?: string;
    nachname?: string;
    telefon?: string;
    email?: string;
    strasse?: string;
    hausnummer?: string;
    postleitzahl?: string;
    ort?: string;
    notizen?: string;
  };
}

export interface Katzenerfassung {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    katzenname?: string;
    rasse?: string;
    geburtsdatum?: string; // Format: YYYY-MM-DD oder ISO String
    geschlecht?: LookupValue;
    farbe?: string;
    impfstatus?: string;
    medikamente?: string;
    besonderheiten?: string;
    besitzer?: string; // applookup -> URL zu 'Kundenverwaltung' Record
  };
}

export interface Zusatzleistungen {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    beschreibung?: string;
    preis?: number;
    leistungsname?: string;
  };
}

export interface Buchungsverwaltung {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    anreisedatum?: string; // Format: YYYY-MM-DD oder ISO String
    abreisedatum?: string; // Format: YYYY-MM-DD oder ISO String
    status?: LookupValue;
    kunde?: string; // applookup -> URL zu 'Kundenverwaltung' Record
    katze?: string; // applookup -> URL zu 'Katzenerfassung' Record
    zusatzleistungen?: string;
    buchungsnotizen?: string;
  };
}

export const APP_IDS = {
  KUNDENVERWALTUNG: '6a3050852e0656d476a5ea3d',
  KATZENERFASSUNG: '6a30508529d39d2825d9ff33',
  ZUSATZLEISTUNGEN: '6a3050845f58acb9cac272a4',
  BUCHUNGSVERWALTUNG: '6a30508571126efb1d6a3d90',
} as const;


export const LOOKUP_OPTIONS: Record<string, Record<string, {key: string, label: string}[]>> = {
  'katzenerfassung': {
    geschlecht: [{ key: "maennlich", label: "Männlich" }, { key: "weiblich", label: "Weiblich" }, { key: "unbekannt", label: "Unbekannt" }],
  },
  'buchungsverwaltung': {
    status: [{ key: "bestaetigt", label: "Bestätigt" }, { key: "laufend", label: "Laufend" }, { key: "abgeschlossen", label: "Abgeschlossen" }, { key: "storniert", label: "Storniert" }, { key: "anfrage", label: "Anfrage" }],
  },
};

export const FIELD_TYPES: Record<string, Record<string, string>> = {
  'kundenverwaltung': {
    'vorname': 'string/text',
    'nachname': 'string/text',
    'telefon': 'string/tel',
    'email': 'string/email',
    'strasse': 'string/text',
    'hausnummer': 'string/text',
    'postleitzahl': 'string/text',
    'ort': 'string/text',
    'notizen': 'string/textarea',
  },
  'katzenerfassung': {
    'katzenname': 'string/text',
    'rasse': 'string/text',
    'geburtsdatum': 'date/date',
    'geschlecht': 'lookup/radio',
    'farbe': 'string/text',
    'impfstatus': 'string/text',
    'medikamente': 'string/textarea',
    'besonderheiten': 'string/textarea',
    'besitzer': 'applookup/select',
  },
  'zusatzleistungen': {
    'beschreibung': 'string/textarea',
    'preis': 'number',
    'leistungsname': 'string/text',
  },
  'buchungsverwaltung': {
    'anreisedatum': 'date/date',
    'abreisedatum': 'date/date',
    'status': 'lookup/select',
    'kunde': 'applookup/select',
    'katze': 'applookup/select',
    'zusatzleistungen': 'multipleapplookup/select',
    'buchungsnotizen': 'string/textarea',
  },
};

type StripLookup<T> = {
  [K in keyof T]: T[K] extends LookupValue | undefined ? string | LookupValue | undefined
    : T[K] extends LookupValue[] | undefined ? string[] | LookupValue[] | undefined
    : T[K];
};

// Helper Types for creating new records (lookup fields as plain strings for API)
export type CreateKundenverwaltung = StripLookup<Kundenverwaltung['fields']>;
export type CreateKatzenerfassung = StripLookup<Katzenerfassung['fields']>;
export type CreateZusatzleistungen = StripLookup<Zusatzleistungen['fields']>;
export type CreateBuchungsverwaltung = StripLookup<Buchungsverwaltung['fields']>;