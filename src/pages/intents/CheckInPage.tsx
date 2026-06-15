import { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Kundenverwaltung, Katzenerfassung, Zusatzleistungen, Buchungsverwaltung } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { LivingAppsService, extractRecordId, createRecordUrl, extractRecordIds } from '@/services/livingAppsService';
import { IntentWizardShell } from '@/components/IntentWizardShell';
import { EntitySelectStep } from '@/components/EntitySelectStep';
import { StatusBadge } from '@/components/StatusBadge';
import { ZusatzleistungenDialog } from '@/components/dialogs/ZusatzleistungenDialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { IconArrowLeft, IconCheck, IconCircleCheck, IconChevronRight, IconCat, IconAlertCircle, IconLoader2 } from '@tabler/icons-react';

const WIZARD_STEPS = [
  { label: 'Buchung wählen' },
  { label: 'Details prüfen' },
  { label: 'Status ändern' },
  { label: 'Zusammenfassung' },
];

const STATUS_LABELS: Record<string, string> = {
  angefragt: 'Angefragt',
  bestaetigt: 'Bestätigt',
  eingecheckt: 'Eingecheckt',
  ausgecheckt: 'Ausgecheckt',
  storniert: 'Storniert',
  laufend: 'Laufend',
  abgeschlossen: 'Abgeschlossen',
  anfrage: 'Anfrage',
};

function formatDate(d?: string): string {
  if (!d) return '—';
  try {
    const date = new Date(d);
    return date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch {
    return d;
  }
}

function formatCurrency(n?: number): string {
  if (n === undefined || n === null) return '0,00 €';
  return n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function CheckInPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  // All data state — hooks BEFORE any early returns
  const [buchungen, setBuchungen] = useState<Buchungsverwaltung[]>([]);
  const [kunden, setKunden] = useState<Kundenverwaltung[]>([]);
  const [katzen, setKatzen] = useState<Katzenerfassung[]>([]);
  const [zusatzleistungen, setZusatzleistungen] = useState<Zusatzleistungen[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  // Wizard state
  const [step, setStep] = useState<number>(() => {
    const s = parseInt(searchParams.get('step') ?? '', 10);
    return s >= 1 && s <= 4 ? s : 1;
  });
  const [selectedBuchungId, setSelectedBuchungId] = useState<string | null>(
    () => searchParams.get('buchungId') ?? null
  );

  // Step 2 state
  const [notizen, setNotizen] = useState('');
  const [savingNotizen, setSavingNotizen] = useState(false);
  const [notizenSaved, setNotizenSaved] = useState(false);
  const [zusatzDialogOpen, setZusatzDialogOpen] = useState(false);
  const [addingZusatz, setAddingZusatz] = useState(false);

  // Step 3 state
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [statusSuccess, setStatusSuccess] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    setError(null);
    try {
      const [bData, kData, kzData, zlData] = await Promise.all([
        LivingAppsService.getBuchungsverwaltung(),
        LivingAppsService.getKundenverwaltung(),
        LivingAppsService.getKatzenerfassung(),
        LivingAppsService.getZusatzleistungen(),
      ]);
      setBuchungen(bData);
      setKunden(kData);
      setKatzen(kzData);
      setZusatzleistungen(zlData);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Fehler beim Laden der Daten'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Sync step + buchungId to URL
  useEffect(() => {
    const params = new URLSearchParams(searchParams);
    if (step > 1) {
      params.set('step', String(step));
    } else {
      params.delete('step');
    }
    if (selectedBuchungId) {
      params.set('buchungId', selectedBuchungId);
    } else {
      params.delete('buchungId');
    }
    setSearchParams(params, { replace: true });
  }, [step, selectedBuchungId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Maps for quick lookup
  const kundenMap = useMemo(() => {
    const m = new Map<string, Kundenverwaltung>();
    kunden.forEach(k => m.set(k.record_id, k));
    return m;
  }, [kunden]);

  const katzenMap = useMemo(() => {
    const m = new Map<string, Katzenerfassung>();
    katzen.forEach(k => m.set(k.record_id, k));
    return m;
  }, [katzen]);

  const zusatzMap = useMemo(() => {
    const m = new Map<string, Zusatzleistungen>();
    zusatzleistungen.forEach(z => m.set(z.record_id, z));
    return m;
  }, [zusatzleistungen]);

  // Filtered bookings: exclude ausgecheckt and storniert
  const activeBuchungen = useMemo(() => {
    return buchungen.filter(b => {
      const statusKey = typeof b.fields.status === 'object' && b.fields.status !== null
        ? (b.fields.status as { key: string }).key
        : b.fields.status as string | undefined;
      return statusKey !== 'ausgecheckt' && statusKey !== 'storniert';
    });
  }, [buchungen]);

  // Selected booking
  const selectedBuchung = useMemo(() => {
    if (!selectedBuchungId) return null;
    return buchungen.find(b => b.record_id === selectedBuchungId) ?? null;
  }, [buchungen, selectedBuchungId]);

  // Booking info helpers
  const selectedKunde = useMemo(() => {
    if (!selectedBuchung?.fields.kunde) return null;
    const id = extractRecordId(selectedBuchung.fields.kunde);
    return id ? kundenMap.get(id) ?? null : null;
  }, [selectedBuchung, kundenMap]);

  const selectedKatze = useMemo(() => {
    if (!selectedBuchung?.fields.katze) return null;
    const id = extractRecordId(selectedBuchung.fields.katze);
    return id ? katzenMap.get(id) ?? null : null;
  }, [selectedBuchung, katzenMap]);

  const selectedZusatzItems = useMemo(() => {
    if (!selectedBuchung?.fields.zusatzleistungen) return [];
    const ids = extractRecordIds(selectedBuchung.fields.zusatzleistungen);
    return ids.map(id => zusatzMap.get(id)).filter((z): z is Zusatzleistungen => z !== undefined);
  }, [selectedBuchung, zusatzMap]);

  const totalZusatz = useMemo(() => {
    return selectedZusatzItems.reduce((sum, z) => sum + (z.fields.preis ?? 0), 0);
  }, [selectedZusatzItems]);

  const currentStatusKey = useMemo(() => {
    if (!selectedBuchung?.fields.status) return '';
    if (typeof selectedBuchung.fields.status === 'object' && selectedBuchung.fields.status !== null) {
      return (selectedBuchung.fields.status as { key: string }).key;
    }
    return selectedBuchung.fields.status as string;
  }, [selectedBuchung]);

  const currentStatusLabel = useMemo(() => {
    return STATUS_LABELS[currentStatusKey] ?? currentStatusKey;
  }, [currentStatusKey]);

  // Initialize notizen when booking is selected
  useEffect(() => {
    if (selectedBuchung) {
      setNotizen(selectedBuchung.fields.buchungsnotizen ?? '');
      setNotizenSaved(false);
      setStatusSuccess(false);
      setStatusError(null);
    }
  }, [selectedBuchung?.record_id]); // eslint-disable-line react-hooks/exhaustive-deps

  function handleSelectBuchung(id: string) {
    setSelectedBuchungId(id);
    setStatusSuccess(false);
    setStatusError(null);
    setStep(2);
  }

  async function handleSaveNotizen() {
    if (!selectedBuchungId) return;
    setSavingNotizen(true);
    try {
      await LivingAppsService.updateBuchungsverwaltungEntry(selectedBuchungId, { buchungsnotizen: notizen });
      setNotizenSaved(true);
      setTimeout(() => setNotizenSaved(false), 2500);
      await fetchAll();
    } finally {
      setSavingNotizen(false);
    }
  }

  async function handleAddZusatzleistung(fields: Zusatzleistungen['fields']) {
    if (!selectedBuchungId) return;
    setAddingZusatz(true);
    try {
      // Create the new Zusatzleistung record
      const result = await LivingAppsService.createZusatzleistungenEntry(fields);
      await fetchAll();
      // Get updated booking to find new record id
      const updatedBuchungen = await LivingAppsService.getBuchungsverwaltung();
      const currentBuchung = updatedBuchungen.find(b => b.record_id === selectedBuchungId);
      const existingIds = currentBuchung
        ? extractRecordIds(currentBuchung.fields.zusatzleistungen)
        : extractRecordIds(selectedBuchung?.fields.zusatzleistungen);

      // Extract the new record ID from the result
      let newId: string | null = null;
      if (result && typeof result === 'object') {
        const entries = Object.entries(result as Record<string, unknown>);
        if (entries.length > 0) {
          newId = entries[0][0];
        }
      }

      if (newId) {
        const allIds = [...new Set([...existingIds, newId])];
        const allUrls = allIds.map(id => createRecordUrl(APP_IDS.ZUSATZLEISTUNGEN, id));
        await LivingAppsService.updateBuchungsverwaltungEntry(selectedBuchungId, {
          zusatzleistungen: allUrls as unknown as string,
        });
      }
      await fetchAll();
    } finally {
      setAddingZusatz(false);
    }
  }

  async function handleStatusChange(newStatus: string) {
    if (!selectedBuchungId) return;
    setStatusUpdating(true);
    setStatusError(null);
    try {
      await LivingAppsService.updateBuchungsverwaltungEntry(selectedBuchungId, { status: newStatus });
      await fetchAll();
      setStatusSuccess(true);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Fehler beim Aktualisieren des Status');
    } finally {
      setStatusUpdating(false);
    }
  }

  function handleReset() {
    setSelectedBuchungId(null);
    setStep(1);
    setStatusSuccess(false);
    setStatusError(null);
    setNotizenSaved(false);
  }

  const bookingSelectItems = useMemo(() => {
    return activeBuchungen.map(b => {
      const katzeId = extractRecordId(b.fields.katze);
      const kundeId = extractRecordId(b.fields.kunde);
      const katzeName = katzeId ? (katzenMap.get(katzeId)?.fields.katzenname ?? '—') : '—';
      const kundeName = kundeId
        ? [kundenMap.get(kundeId)?.fields.vorname, kundenMap.get(kundeId)?.fields.nachname]
            .filter(Boolean).join(' ') || '—'
        : '—';
      const statusKey = typeof b.fields.status === 'object' && b.fields.status !== null
        ? (b.fields.status as { key: string }).key
        : (b.fields.status as string | undefined) ?? '';
      const statusLabel = STATUS_LABELS[statusKey] ?? statusKey;
      return {
        id: b.record_id,
        title: `${katzeName} · ${kundeName}`,
        subtitle: `${formatDate(b.fields.anreisedatum)} → ${formatDate(b.fields.abreisedatum)}`,
        status: statusKey ? { key: statusKey, label: statusLabel } : undefined,
        icon: <IconCat size={20} className="text-primary" />,
      };
    });
  }, [activeBuchungen, katzenMap, kundenMap]);

  return (
    <IntentWizardShell
      title="Check-In & Check-Out"
      subtitle="Buchungen einchecken, Details prüfen und Status verwalten"
      steps={WIZARD_STEPS}
      currentStep={step}
      onStepChange={setStep}
      loading={loading}
      error={error}
      onRetry={fetchAll}
    >
      {/* Step 1: Buchung wählen */}
      {step === 1 && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold mb-1">Buchung auswählen</h2>
            <p className="text-sm text-muted-foreground">
              Wähle eine aktive Buchung aus, um den Check-In oder Check-Out durchzuführen.
            </p>
          </div>
          {activeBuchungen.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
              <IconCat size={40} className="opacity-30" />
              <p className="text-sm">Keine aktiven Buchungen vorhanden.</p>
              <a href="#/buchungsverwaltung">
                <Button variant="outline" size="sm">Zur Buchungsübersicht</Button>
              </a>
            </div>
          ) : (
            <EntitySelectStep
              items={bookingSelectItems}
              onSelect={handleSelectBuchung}
              searchPlaceholder="Katze oder Kunde suchen..."
              emptyIcon={<IconCat size={32} />}
              emptyText="Keine passenden Buchungen gefunden."
            />
          )}
        </div>
      )}

      {/* Step 2: Details prüfen */}
      {step === 2 && selectedBuchung && (
        <div className="space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="text-lg font-semibold">Details prüfen</h2>
              <p className="text-sm text-muted-foreground">Überprüfe alle Buchungsdetails.</p>
            </div>
            {selectedZusatzItems.length > 0 && (
              <div className="flex items-center gap-2 px-3 py-1.5 bg-primary/10 rounded-full text-sm font-medium text-primary">
                <span>{selectedZusatzItems.length} Zusatzleistung{selectedZusatzItems.length !== 1 ? 'en' : ''}</span>
                <span>·</span>
                <span>{formatCurrency(totalZusatz)}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Kundendaten */}
            <div className="rounded-2xl border bg-card p-4 overflow-hidden space-y-3">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Kunde</h3>
              {selectedKunde ? (
                <div className="space-y-1.5">
                  <p className="font-medium">
                    {[selectedKunde.fields.vorname, selectedKunde.fields.nachname].filter(Boolean).join(' ') || '—'}
                  </p>
                  {selectedKunde.fields.telefon && (
                    <p className="text-sm text-muted-foreground truncate">{selectedKunde.fields.telefon}</p>
                  )}
                  {selectedKunde.fields.email && (
                    <p className="text-sm text-muted-foreground truncate">{selectedKunde.fields.email}</p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Kein Kunde verknüpft</p>
              )}
            </div>

            {/* Katzendaten */}
            <div className="rounded-2xl border bg-card p-4 overflow-hidden space-y-3">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Katze</h3>
              {selectedKatze ? (
                <div className="space-y-1.5">
                  <p className="font-medium">{selectedKatze.fields.katzenname ?? '—'}</p>
                  {selectedKatze.fields.rasse && (
                    <p className="text-sm text-muted-foreground">{selectedKatze.fields.rasse}</p>
                  )}
                  <div className="flex flex-wrap gap-2 text-xs">
                    {selectedKatze.fields.farbe && (
                      <span className="px-2 py-0.5 bg-secondary rounded-full">{selectedKatze.fields.farbe}</span>
                    )}
                    {selectedKatze.fields.impfstatus && (
                      <span className="px-2 py-0.5 bg-green-100 text-green-700 rounded-full">{selectedKatze.fields.impfstatus}</span>
                    )}
                  </div>
                  {selectedKatze.fields.medikamente && (
                    <div className="mt-1">
                      <span className="text-xs font-medium text-amber-700">Medikamente: </span>
                      <span className="text-xs text-muted-foreground">{selectedKatze.fields.medikamente}</span>
                    </div>
                  )}
                  {selectedKatze.fields.besonderheiten && (
                    <div>
                      <span className="text-xs font-medium text-muted-foreground">Besonderheiten: </span>
                      <span className="text-xs text-muted-foreground">{selectedKatze.fields.besonderheiten}</span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Keine Katze verknüpft</p>
              )}
            </div>

            {/* Reisedaten */}
            <div className="rounded-2xl border bg-card p-4 overflow-hidden space-y-3">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Aufenthalt</h3>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm text-muted-foreground">Anreise</span>
                  <span className="text-sm font-medium">{formatDate(selectedBuchung.fields.anreisedatum)}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm text-muted-foreground">Abreise</span>
                  <span className="text-sm font-medium">{formatDate(selectedBuchung.fields.abreisedatum)}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm text-muted-foreground">Status</span>
                  <StatusBadge statusKey={currentStatusKey} label={currentStatusLabel} />
                </div>
              </div>
            </div>

            {/* Zusatzleistungen */}
            <div className="rounded-2xl border bg-card p-4 overflow-hidden space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Zusatzleistungen</h3>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setZusatzDialogOpen(true)}
                  disabled={addingZusatz}
                  className="text-xs h-7 px-2"
                >
                  {addingZusatz ? (
                    <IconLoader2 size={12} className="mr-1 animate-spin" />
                  ) : null}
                  + Hinzufügen
                </Button>
              </div>
              {selectedZusatzItems.length === 0 ? (
                <p className="text-sm text-muted-foreground">Keine Zusatzleistungen gebucht</p>
              ) : (
                <div className="space-y-1.5">
                  {selectedZusatzItems.map(z => (
                    <div key={z.record_id} className="flex items-center justify-between gap-2">
                      <span className="text-sm truncate min-w-0">{z.fields.leistungsname ?? '—'}</span>
                      <span className="text-sm font-medium shrink-0">{formatCurrency(z.fields.preis)}</span>
                    </div>
                  ))}
                  <div className="pt-2 border-t flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">Gesamt</span>
                    <span className="text-sm font-bold">{formatCurrency(totalZusatz)}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Buchungsnotizen */}
          <div className="rounded-2xl border bg-card p-4 overflow-hidden space-y-3">
            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Buchungsnotizen</h3>
            <Textarea
              placeholder="Notizen zur Buchung eingeben..."
              value={notizen}
              onChange={e => { setNotizen(e.target.value); setNotizenSaved(false); }}
              rows={3}
              className="w-full resize-none"
            />
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleSaveNotizen}
                disabled={savingNotizen}
              >
                {savingNotizen ? (
                  <IconLoader2 size={14} className="mr-1 animate-spin" />
                ) : notizenSaved ? (
                  <IconCheck size={14} className="mr-1 text-green-600" />
                ) : null}
                {notizenSaved ? 'Gespeichert' : 'Notizen speichern'}
              </Button>
              {notizenSaved && (
                <span className="text-xs text-green-600 font-medium">Erfolgreich gespeichert</span>
              )}
            </div>
          </div>

          {/* Navigation */}
          <div className="flex items-center justify-between pt-2">
            <Button variant="outline" onClick={() => setStep(1)}>
              <IconArrowLeft size={16} className="mr-2" />
              Zurück
            </Button>
            <Button onClick={() => setStep(3)}>
              Weiter zu Status
              <IconChevronRight size={16} className="ml-2" />
            </Button>
          </div>

          <ZusatzleistungenDialog
            open={zusatzDialogOpen}
            onClose={() => setZusatzDialogOpen(false)}
            onSubmit={async (fields) => {
              await handleAddZusatzleistung(fields);
              setZusatzDialogOpen(false);
            }}
          />
        </div>
      )}

      {/* Step 2 fallback if no booking selected */}
      {step === 2 && !selectedBuchung && (
        <div className="flex flex-col items-center justify-center py-16 gap-4 text-muted-foreground">
          <IconAlertCircle size={32} className="opacity-40" />
          <p className="text-sm">Keine Buchung ausgewählt. Bitte kehre zu Schritt 1 zurück.</p>
          <Button variant="outline" onClick={() => setStep(1)}>
            <IconArrowLeft size={16} className="mr-2" />
            Zur Buchungsauswahl
          </Button>
        </div>
      )}

      {/* Step 3: Status ändern */}
      {step === 3 && selectedBuchung && (
        <div className="space-y-5">
          <div>
            <h2 className="text-lg font-semibold">Status ändern</h2>
            <p className="text-sm text-muted-foreground">Führe den Check-In oder Check-Out für diese Buchung durch.</p>
          </div>

          <div className="rounded-2xl border bg-card p-5 overflow-hidden space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <IconCat size={20} className="text-primary" />
              </div>
              <div className="min-w-0">
                <p className="font-medium truncate">
                  {selectedKatze?.fields.katzenname ?? '—'}
                  {selectedKunde && (
                    <span className="text-muted-foreground font-normal">
                      {' '}· {[selectedKunde.fields.vorname, selectedKunde.fields.nachname].filter(Boolean).join(' ')}
                    </span>
                  )}
                </p>
                <p className="text-sm text-muted-foreground">
                  {formatDate(selectedBuchung.fields.anreisedatum)} → {formatDate(selectedBuchung.fields.abreisedatum)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 bg-secondary/50 rounded-xl">
              <span className="text-sm text-muted-foreground">Aktueller Status:</span>
              <StatusBadge statusKey={currentStatusKey} label={currentStatusLabel} />
            </div>

            {statusError && (
              <div className="flex items-center gap-2 p-3 bg-destructive/10 text-destructive rounded-xl text-sm">
                <IconAlertCircle size={16} />
                <span>{statusError}</span>
              </div>
            )}

            {statusSuccess && (
              <div className="flex items-center gap-2 p-3 bg-green-50 text-green-700 rounded-xl text-sm">
                <IconCircleCheck size={16} />
                <span>Status erfolgreich geändert auf: <strong>{currentStatusLabel}</strong></span>
              </div>
            )}

            <div className="space-y-2">
              {currentStatusKey === 'angefragt' && (
                <Button
                  className="w-full"
                  onClick={() => handleStatusChange('bestaetigt')}
                  disabled={statusUpdating}
                >
                  {statusUpdating ? (
                    <IconLoader2 size={16} className="mr-2 animate-spin" />
                  ) : (
                    <IconCheck size={16} className="mr-2" />
                  )}
                  Buchung bestätigen
                </Button>
              )}
              {(currentStatusKey === 'bestaetigt' || currentStatusKey === 'anfrage') && (
                <Button
                  className="w-full"
                  onClick={() => handleStatusChange('eingecheckt')}
                  disabled={statusUpdating}
                >
                  {statusUpdating ? (
                    <IconLoader2 size={16} className="mr-2 animate-spin" />
                  ) : (
                    <IconCircleCheck size={16} className="mr-2" />
                  )}
                  Check-In durchführen
                </Button>
              )}
              {(currentStatusKey === 'eingecheckt' || currentStatusKey === 'laufend') && (
                <Button
                  className="w-full"
                  variant="default"
                  onClick={() => handleStatusChange('ausgecheckt')}
                  disabled={statusUpdating}
                >
                  {statusUpdating ? (
                    <IconLoader2 size={16} className="mr-2 animate-spin" />
                  ) : (
                    <IconCircleCheck size={16} className="mr-2" />
                  )}
                  Check-Out durchführen
                </Button>
              )}
              {(currentStatusKey === 'ausgecheckt' || currentStatusKey === 'abgeschlossen') && (
                <div className="flex items-center gap-2 p-3 bg-green-50 text-green-700 rounded-xl text-sm">
                  <IconCircleCheck size={16} />
                  <span>Diese Buchung wurde bereits ausgecheckt.</span>
                </div>
              )}
              {!['angefragt', 'bestaetigt', 'eingecheckt', 'laufend', 'anfrage', 'ausgecheckt', 'abgeschlossen'].includes(currentStatusKey) && (
                <p className="text-sm text-muted-foreground text-center py-2">
                  Für diesen Status sind keine Aktionen verfügbar.
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <Button variant="outline" onClick={() => setStep(2)}>
              <IconArrowLeft size={16} className="mr-2" />
              Zurück
            </Button>
            <Button onClick={() => setStep(4)}>
              Zur Zusammenfassung
              <IconChevronRight size={16} className="ml-2" />
            </Button>
          </div>
        </div>
      )}

      {/* Step 3 fallback */}
      {step === 3 && !selectedBuchung && (
        <div className="flex flex-col items-center justify-center py-16 gap-4 text-muted-foreground">
          <IconAlertCircle size={32} className="opacity-40" />
          <p className="text-sm">Keine Buchung ausgewählt.</p>
          <Button variant="outline" onClick={() => setStep(1)}>
            <IconArrowLeft size={16} className="mr-2" />
            Zur Buchungsauswahl
          </Button>
        </div>
      )}

      {/* Step 4: Zusammenfassung */}
      {step === 4 && selectedBuchung && (
        <div className="space-y-5">
          <div className="flex flex-col items-center gap-3 py-4">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${
              currentStatusKey === 'ausgecheckt' || currentStatusKey === 'abgeschlossen'
                ? 'bg-green-100'
                : currentStatusKey === 'eingecheckt' || currentStatusKey === 'laufend'
                ? 'bg-blue-100'
                : 'bg-primary/10'
            }`}>
              <IconCircleCheck
                size={28}
                className={
                  currentStatusKey === 'ausgecheckt' || currentStatusKey === 'abgeschlossen'
                    ? 'text-green-600'
                    : currentStatusKey === 'eingecheckt' || currentStatusKey === 'laufend'
                    ? 'text-blue-600'
                    : 'text-primary'
                }
              />
            </div>
            <div className="text-center">
              <h2 className="text-lg font-semibold">Buchung abgeschlossen</h2>
              <p className="text-sm text-muted-foreground mt-0.5">Hier ist die vollständige Zusammenfassung.</p>
            </div>
            <StatusBadge statusKey={currentStatusKey} label={currentStatusLabel} />
          </div>

          <div className="rounded-2xl border bg-card overflow-hidden">
            <div className="p-4 border-b">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Kunde</h3>
              {selectedKunde ? (
                <div className="mt-2 space-y-0.5">
                  <p className="font-medium">
                    {[selectedKunde.fields.vorname, selectedKunde.fields.nachname].filter(Boolean).join(' ') || '—'}
                  </p>
                  {selectedKunde.fields.telefon && (
                    <p className="text-sm text-muted-foreground">{selectedKunde.fields.telefon}</p>
                  )}
                  {selectedKunde.fields.email && (
                    <p className="text-sm text-muted-foreground truncate">{selectedKunde.fields.email}</p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground mt-2">—</p>
              )}
            </div>

            <div className="p-4 border-b">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Katze</h3>
              {selectedKatze ? (
                <div className="mt-2 space-y-0.5">
                  <p className="font-medium">{selectedKatze.fields.katzenname ?? '—'}</p>
                  <div className="flex flex-wrap gap-1.5 text-xs mt-1">
                    {selectedKatze.fields.rasse && (
                      <span className="px-2 py-0.5 bg-secondary rounded-full">{selectedKatze.fields.rasse}</span>
                    )}
                    {selectedKatze.fields.farbe && (
                      <span className="px-2 py-0.5 bg-secondary rounded-full">{selectedKatze.fields.farbe}</span>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground mt-2">—</p>
              )}
            </div>

            <div className="p-4 border-b">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Aufenthalt</h3>
              <div className="mt-2 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Anreise</span>
                  <span className="text-sm font-medium">{formatDate(selectedBuchung.fields.anreisedatum)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Abreise</span>
                  <span className="text-sm font-medium">{formatDate(selectedBuchung.fields.abreisedatum)}</span>
                </div>
              </div>
            </div>

            <div className="p-4">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-2">Zusatzleistungen</h3>
              {selectedZusatzItems.length === 0 ? (
                <p className="text-sm text-muted-foreground">Keine Zusatzleistungen</p>
              ) : (
                <div className="space-y-1.5">
                  {selectedZusatzItems.map(z => (
                    <div key={z.record_id} className="flex items-center justify-between gap-2">
                      <span className="text-sm truncate min-w-0">{z.fields.leistungsname ?? '—'}</span>
                      <span className="text-sm text-muted-foreground shrink-0">{formatCurrency(z.fields.preis)}</span>
                    </div>
                  ))}
                  <div className="pt-2 border-t mt-2 flex items-center justify-between gap-2">
                    <span className="text-base font-semibold">Gesamtbetrag</span>
                    <span className="text-base font-bold">{formatCurrency(totalZusatz)}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {selectedBuchung.fields.buchungsnotizen && (
            <div className="rounded-2xl border bg-card p-4 overflow-hidden">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-2">Notizen</h3>
              <p className="text-sm text-foreground whitespace-pre-wrap">{selectedBuchung.fields.buchungsnotizen}</p>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Button variant="outline" className="flex-1" onClick={handleReset}>
              Neue Buchung prüfen
            </Button>
            <a href="#/buchungsverwaltung" className="flex-1">
              <Button className="w-full">
                Zur Buchungsübersicht
                <IconChevronRight size={16} className="ml-2" />
              </Button>
            </a>
          </div>
        </div>
      )}

      {/* Step 4 fallback */}
      {step === 4 && !selectedBuchung && (
        <div className="flex flex-col items-center justify-center py-16 gap-4 text-muted-foreground">
          <IconAlertCircle size={32} className="opacity-40" />
          <p className="text-sm">Keine Buchung ausgewählt.</p>
          <Button variant="outline" onClick={() => setStep(1)}>
            <IconArrowLeft size={16} className="mr-2" />
            Zur Buchungsauswahl
          </Button>
        </div>
      )}
    </IntentWizardShell>
  );
}
