import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Kundenverwaltung, Katzenerfassung, Zusatzleistungen } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { LivingAppsService, extractRecordId, createRecordUrl } from '@/services/livingAppsService';
import { useDashboardData } from '@/hooks/useDashboardData';
import { IntentWizardShell } from '@/components/IntentWizardShell';
import { EntitySelectStep } from '@/components/EntitySelectStep';
import { KundenverwaltungDialog } from '@/components/dialogs/KundenverwaltungDialog';
import { KatzenerfassungDialog } from '@/components/dialogs/KatzenerfassungDialog';
import { ZusatzleistungenDialog } from '@/components/dialogs/ZusatzleistungenDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import {
  IconCircleCheck,
  IconChevronRight,
  IconChevronLeft,
  IconCalendar,
  IconUser,
  IconCat,
  IconPlus,
  IconReceipt,
} from '@tabler/icons-react';

const WIZARD_STEPS = [
  { label: 'Kunde' },
  { label: 'Katze' },
  { label: 'Zeitraum' },
  { label: 'Bestätigung' },
];

function computeNights(anreise: string, abreise: string): number {
  if (!anreise || !abreise) return 0;
  const a = new Date(anreise);
  const b = new Date(abreise);
  const diff = b.getTime() - a.getTime();
  return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
}

export default function NeueBuchungPage() {
  const [searchParams] = useSearchParams();

  const { kundenverwaltung, katzenerfassung, zusatzleistungen, loading, error, fetchAll } =
    useDashboardData();

  // Step state — initialize from URL
  const urlStep = parseInt(searchParams.get('step') ?? '1', 10);
  const urlKundeId = searchParams.get('kundeId') ?? null;
  const initialStep = urlStep >= 1 && urlStep <= 4 ? urlStep : 1;

  const [currentStep, setCurrentStep] = useState(initialStep);

  // Selection state
  const [selectedKunde, setSelectedKunde] = useState<Kundenverwaltung | null>(null);
  const [selectedKatze, setSelectedKatze] = useState<Katzenerfassung | null>(null);

  // Step 3 state
  const [anreisedatum, setAnreisedatum] = useState('');
  const [abreisedatum, setAbreisedatum] = useState('');
  const [selectedZusatzIds, setSelectedZusatzIds] = useState<string[]>([]);
  const [buchungsnotizen, setBuchungsnotizen] = useState('');

  // Step 4 state
  const [createdBuchungId, setCreatedBuchungId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Dialog state
  const [kundeDialogOpen, setKundeDialogOpen] = useState(false);
  const [katzeDialogOpen, setKatzeDialogOpen] = useState(false);
  const [zusatzDialogOpen, setZusatzDialogOpen] = useState(false);

  // Pre-select kunde from URL param after data loads
  useEffect(() => {
    if (urlKundeId && kundenverwaltung.length > 0 && !selectedKunde) {
      const found = kundenverwaltung.find(k => k.record_id === urlKundeId);
      if (found) {
        setSelectedKunde(found);
        if (currentStep === 1) setCurrentStep(2);
      }
    }
  }, [urlKundeId, kundenverwaltung, selectedKunde, currentStep]);

  // Cats filtered by selected customer
  const filteredKatzen = useMemo(() => {
    if (!selectedKunde) return [];
    return katzenerfassung.filter(k => {
      const ownerId = extractRecordId(k.fields.besitzer);
      return ownerId === selectedKunde.record_id;
    });
  }, [katzenerfassung, selectedKunde]);

  // Selected Zusatzleistungen records
  const selectedZusatz = useMemo(
    () => zusatzleistungen.filter(z => selectedZusatzIds.includes(z.record_id)),
    [zusatzleistungen, selectedZusatzIds]
  );

  const gesamtbetrag = useMemo(
    () => selectedZusatz.reduce((sum, z) => sum + (z.fields.preis ?? 0), 0),
    [selectedZusatz]
  );

  const nights = computeNights(anreisedatum, abreisedatum);

  // Handlers
  function handleSelectKunde(id: string) {
    const k = kundenverwaltung.find(k => k.record_id === id) ?? null;
    setSelectedKunde(k);
    setSelectedKatze(null);
  }

  function handleSelectKatze(id: string) {
    const k = katzenerfassung.find(k => k.record_id === id) ?? null;
    setSelectedKatze(k);
  }

  function toggleZusatz(id: string) {
    setSelectedZusatzIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  }

  async function handleSubmit() {
    if (!selectedKunde || !selectedKatze || !anreisedatum || !abreisedatum) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await LivingAppsService.createBuchungsverwaltungEntry({
        anreisedatum,
        abreisedatum,
        status: 'anfrage',
        kunde: createRecordUrl(APP_IDS.KUNDENVERWALTUNG, selectedKunde.record_id),
        katze: createRecordUrl(APP_IDS.KATZENERFASSUNG, selectedKatze.record_id),
        zusatzleistungen: selectedZusatzIds.map(id =>
          createRecordUrl(APP_IDS.ZUSATZLEISTUNGEN, id)
        ) as unknown as string,
        buchungsnotizen: buchungsnotizen || undefined,
      });
      // Extract created record id from response
      const entries = Object.entries(result as Record<string, unknown>);
      const id = entries.length > 0 ? (entries[0][0] as string) : null;
      setCreatedBuchungId(id);
      await fetchAll();
      setCurrentStep(4);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unbekannter Fehler');
    } finally {
      setSubmitting(false);
    }
  }

  function resetWizard() {
    setCurrentStep(1);
    setSelectedKunde(null);
    setSelectedKatze(null);
    setAnreisedatum('');
    setAbreisedatum('');
    setSelectedZusatzIds([]);
    setBuchungsnotizen('');
    setCreatedBuchungId(null);
    setSubmitError(null);
  }

  const kundeName = selectedKunde
    ? `${selectedKunde.fields.vorname ?? ''} ${selectedKunde.fields.nachname ?? ''}`.trim()
    : '';
  const katzeName = selectedKatze?.fields.katzenname ?? '';

  return (
    <IntentWizardShell
      title="Neue Buchung anlegen"
      subtitle="Erstelle eine neue Buchung in wenigen Schritten."
      steps={WIZARD_STEPS}
      currentStep={currentStep}
      onStepChange={setCurrentStep}
      loading={loading}
      error={error}
      onRetry={fetchAll}
    >
      {/* ── STEP 1: Kunde wählen ── */}
      {currentStep === 1 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
              <IconUser size={16} className="text-primary" />
            </div>
            <div>
              <h2 className="text-base font-semibold">Kunden auswählen</h2>
              <p className="text-xs text-muted-foreground">Wähle den Kunden für diese Buchung aus.</p>
            </div>
          </div>

          <EntitySelectStep
            items={kundenverwaltung.map(k => ({
              id: k.record_id,
              title: `${k.fields.vorname ?? ''} ${k.fields.nachname ?? ''}`.trim() || '(Unbekannt)',
              subtitle: k.fields.email ?? k.fields.telefon ?? undefined,
            }))}
            onSelect={id => {
              handleSelectKunde(id);
            }}
            searchPlaceholder="Kunden suchen..."
            emptyText="Noch keine Kunden vorhanden."
            emptyIcon={<IconUser size={32} />}
            createLabel="Neuen Kunden anlegen"
            onCreateNew={() => setKundeDialogOpen(true)}
            createDialog={
              <KundenverwaltungDialog
                open={kundeDialogOpen}
                onClose={() => setKundeDialogOpen(false)}
                onSubmit={async fields => {
                  await LivingAppsService.createKundenverwaltungEntry(fields);
                  await fetchAll();
                  setKundeDialogOpen(false);
                }}
              />
            }
          />

          {selectedKunde && (
            <div className="rounded-xl border bg-primary/5 p-4 flex items-center justify-between gap-3 overflow-hidden">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground mb-0.5">Ausgewählt</p>
                <p className="font-semibold truncate">{kundeName}</p>
                {selectedKunde.fields.email && (
                  <p className="text-xs text-muted-foreground truncate">{selectedKunde.fields.email}</p>
                )}
              </div>
              <Button onClick={() => setCurrentStep(2)} className="shrink-0 gap-1.5">
                Weiter
                <IconChevronRight size={16} />
              </Button>
            </div>
          )}
        </div>
      )}

      {/* ── STEP 2: Katze wählen ── */}
      {currentStep === 2 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
              <IconCat size={16} className="text-primary" />
            </div>
            <div>
              <h2 className="text-base font-semibold">Katze auswählen</h2>
              <p className="text-xs text-muted-foreground">
                Katzen von <span className="font-medium">{kundeName}</span>
              </p>
            </div>
          </div>

          <EntitySelectStep
            items={filteredKatzen.map(k => ({
              id: k.record_id,
              title: k.fields.katzenname ?? '(Unbekannt)',
              subtitle:
                [k.fields.rasse, k.fields.farbe].filter(Boolean).join(' · ') || undefined,
            }))}
            onSelect={id => {
              handleSelectKatze(id);
            }}
            searchPlaceholder="Katze suchen..."
            emptyText="Keine Katzen für diesen Kunden gefunden."
            emptyIcon={<IconCat size={32} />}
            createLabel="Neue Katze anlegen"
            onCreateNew={() => setKatzeDialogOpen(true)}
            createDialog={
              <KatzenerfassungDialog
                open={katzeDialogOpen}
                onClose={() => setKatzeDialogOpen(false)}
                onSubmit={async fields => {
                  await LivingAppsService.createKatzenerfassungEntry(fields);
                  await fetchAll();
                  setKatzeDialogOpen(false);
                }}
                defaultValues={{
                  besitzer: createRecordUrl(APP_IDS.KUNDENVERWALTUNG, selectedKunde!.record_id),
                }}
                kundenverwaltungList={kundenverwaltung}
              />
            }
          />

          {selectedKatze && (
            <div className="rounded-xl border bg-primary/5 p-4 flex items-center justify-between gap-3 overflow-hidden">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground mb-0.5">Ausgewählt</p>
                <p className="font-semibold truncate">{katzeName}</p>
                {selectedKatze.fields.rasse && (
                  <p className="text-xs text-muted-foreground truncate">
                    {[selectedKatze.fields.rasse, selectedKatze.fields.farbe]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>
              <Button onClick={() => setCurrentStep(3)} className="shrink-0 gap-1.5">
                Weiter
                <IconChevronRight size={16} />
              </Button>
            </div>
          )}

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCurrentStep(1)}
            className="gap-1.5 text-muted-foreground"
          >
            <IconChevronLeft size={15} />
            Zurück
          </Button>
        </div>
      )}

      {/* ── STEP 3: Zeitraum & Zusatzleistungen ── */}
      {currentStep === 3 && (
        <div className="space-y-6">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
              <IconCalendar size={16} className="text-primary" />
            </div>
            <div>
              <h2 className="text-base font-semibold">Zeitraum & Zusatzleistungen</h2>
              <p className="text-xs text-muted-foreground">
                Wähle den Aufenthaltszeitraum und optionale Zusatzleistungen.
              </p>
            </div>
          </div>

          {/* Date inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="anreise">Anreisedatum *</Label>
              <Input
                id="anreise"
                type="date"
                value={anreisedatum}
                onChange={e => setAnreisedatum(e.target.value)}
                className="w-full"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="abreise">Abreisedatum *</Label>
              <Input
                id="abreise"
                type="date"
                value={abreisedatum}
                min={anreisedatum || undefined}
                onChange={e => setAbreisedatum(e.target.value)}
                className="w-full"
                required
              />
            </div>
          </div>

          {/* Nights display */}
          {anreisedatum && abreisedatum && (
            <div className="rounded-lg bg-muted/60 px-4 py-3 text-sm flex items-center gap-2">
              <IconCalendar size={15} className="text-muted-foreground shrink-0" />
              {nights > 0 ? (
                <span>
                  <span className="font-semibold">{nights}</span>{' '}
                  {nights === 1 ? 'Nacht' : 'Nächte'} Aufenthalt
                </span>
              ) : (
                <span className="text-destructive">
                  Das Abreisedatum muss nach dem Anreisedatum liegen.
                </span>
              )}
            </div>
          )}

          {/* Zusatzleistungen */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-semibold">Zusatzleistungen</Label>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setZusatzDialogOpen(true)}
                className="gap-1.5 text-xs"
              >
                <IconPlus size={13} />
                Neue Leistung
              </Button>
            </div>

            {zusatzleistungen.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">
                Noch keine Zusatzleistungen vorhanden.
              </p>
            ) : (
              <div className="space-y-2">
                {zusatzleistungen.map((z: Zusatzleistungen) => (
                  <label
                    key={z.record_id}
                    className="flex items-center gap-3 p-3 rounded-xl border bg-card cursor-pointer hover:bg-accent transition-colors overflow-hidden"
                  >
                    <Checkbox
                      checked={selectedZusatzIds.includes(z.record_id)}
                      onCheckedChange={() => toggleZusatz(z.record_id)}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {z.fields.leistungsname ?? '(Unbekannt)'}
                      </p>
                      {z.fields.beschreibung && (
                        <p className="text-xs text-muted-foreground truncate">
                          {z.fields.beschreibung}
                        </p>
                      )}
                    </div>
                    {z.fields.preis !== undefined && (
                      <span className="text-sm font-semibold shrink-0">
                        {z.fields.preis.toFixed(2)} €
                      </span>
                    )}
                  </label>
                ))}
              </div>
            )}

            <ZusatzleistungenDialog
              open={zusatzDialogOpen}
              onClose={() => setZusatzDialogOpen(false)}
              onSubmit={async fields => {
                await LivingAppsService.createZusatzleistungenEntry(fields);
                await fetchAll();
                setZusatzDialogOpen(false);
              }}
            />
          </div>

          {/* Live total */}
          {selectedZusatzIds.length > 0 && (
            <div className="rounded-xl border bg-primary/5 p-4 flex items-center justify-between gap-3 overflow-hidden">
              <div className="flex items-center gap-2">
                <IconReceipt size={16} className="text-primary shrink-0" />
                <span className="text-sm font-medium">Gesamtbetrag Zusatzleistungen</span>
              </div>
              <span className="text-lg font-bold">{gesamtbetrag.toFixed(2)} €</span>
            </div>
          )}

          {/* Buchungsnotizen */}
          <div className="space-y-1.5">
            <Label htmlFor="notizen">Buchungsnotizen (optional)</Label>
            <Textarea
              id="notizen"
              placeholder="Besondere Hinweise, Wünsche oder Anmerkungen..."
              value={buchungsnotizen}
              onChange={e => setBuchungsnotizen(e.target.value)}
              rows={3}
              className="w-full resize-none"
            />
          </div>

          {submitError && (
            <div className="rounded-lg bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive">
              {submitError}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between gap-3 pt-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCurrentStep(2)}
              className="gap-1.5 text-muted-foreground"
            >
              <IconChevronLeft size={15} />
              Zurück
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={
                !anreisedatum || !abreisedatum || nights <= 0 || submitting
              }
              className="gap-1.5"
            >
              {submitting ? 'Wird erstellt...' : 'Buchung erstellen'}
              {!submitting && <IconChevronRight size={16} />}
            </Button>
          </div>
        </div>
      )}

      {/* ── STEP 4: Zusammenfassung ── */}
      {currentStep === 4 && (
        <div className="space-y-6">
          {/* Success card */}
          <div className="rounded-2xl border bg-card p-6 text-center space-y-3 overflow-hidden">
            <div className="flex justify-center">
              <div className="w-14 h-14 rounded-full bg-green-100 flex items-center justify-center">
                <IconCircleCheck size={30} className="text-green-600" />
              </div>
            </div>
            <div>
              <h2 className="text-xl font-bold">Buchung erfolgreich erstellt!</h2>
              {createdBuchungId && (
                <p className="text-xs text-muted-foreground mt-1">ID: {createdBuchungId}</p>
              )}
            </div>
          </div>

          {/* Summary details */}
          <div className="rounded-xl border bg-card overflow-hidden">
            <div className="p-4 border-b bg-muted/30">
              <h3 className="font-semibold text-sm">Buchungsübersicht</h3>
            </div>
            <div className="divide-y">
              <div className="px-4 py-3 flex items-start gap-3">
                <IconUser size={15} className="text-muted-foreground mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Kunde</p>
                  <p className="text-sm font-medium truncate">{kundeName}</p>
                  {selectedKunde?.fields.email && (
                    <p className="text-xs text-muted-foreground truncate">
                      {selectedKunde.fields.email}
                    </p>
                  )}
                </div>
              </div>
              <div className="px-4 py-3 flex items-start gap-3">
                <IconCat size={15} className="text-muted-foreground mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Katze</p>
                  <p className="text-sm font-medium truncate">{katzeName}</p>
                  {selectedKatze?.fields.rasse && (
                    <p className="text-xs text-muted-foreground truncate">
                      {[selectedKatze.fields.rasse, selectedKatze.fields.farbe]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>
              </div>
              <div className="px-4 py-3 flex items-start gap-3">
                <IconCalendar size={15} className="text-muted-foreground mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Zeitraum</p>
                  <p className="text-sm font-medium">
                    {anreisedatum} → {abreisedatum}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {nights} {nights === 1 ? 'Nacht' : 'Nächte'}
                  </p>
                </div>
              </div>
              {selectedZusatz.length > 0 && (
                <div className="px-4 py-3 flex items-start gap-3">
                  <IconReceipt size={15} className="text-muted-foreground mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted-foreground mb-1">Zusatzleistungen</p>
                    <div className="space-y-1">
                      {selectedZusatz.map(z => (
                        <div key={z.record_id} className="flex items-center justify-between gap-2">
                          <p className="text-sm truncate">
                            {z.fields.leistungsname ?? '(Unbekannt)'}
                          </p>
                          {z.fields.preis !== undefined && (
                            <p className="text-sm font-medium shrink-0">
                              {z.fields.preis.toFixed(2)} €
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              <div className="px-4 py-3 flex items-center justify-between">
                <span className="text-sm font-semibold">Gesamtbetrag Zusatzleistungen</span>
                <span className="text-base font-bold">{gesamtbetrag.toFixed(2)} €</span>
              </div>
            </div>
          </div>

          {buchungsnotizen && (
            <div className="rounded-xl border bg-card px-4 py-3 overflow-hidden">
              <p className="text-xs text-muted-foreground mb-1">Buchungsnotizen</p>
              <p className="text-sm">{buchungsnotizen}</p>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-col sm:flex-row gap-3">
            <Button variant="outline" onClick={resetWizard} className="flex-1 gap-1.5">
              <IconPlus size={15} />
              Neue Buchung starten
            </Button>
            <Button
              className="flex-1 gap-1.5"
              onClick={() => {
                window.location.href = '#/buchungsverwaltung';
              }}
            >
              Zur Buchungsübersicht
              <IconChevronRight size={15} />
            </Button>
          </div>
        </div>
      )}
    </IntentWizardShell>
  );
}
