import { useDashboardData } from '@/hooks/useDashboardData';
import { enrichKatzenerfassung, enrichBuchungsverwaltung } from '@/lib/enrich';
import type { EnrichedBuchungsverwaltung } from '@/types/enriched';
import { APP_IDS, LOOKUP_OPTIONS } from '@/types/app';
import { LivingAppsService, createRecordUrl, extractRecordId } from '@/services/livingAppsService';
import { formatDate, formatCurrency } from '@/lib/formatters';
import { useState, useMemo } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { StatCard } from '@/components/StatCard';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { BuchungsverwaltungDialog } from '@/components/dialogs/BuchungsverwaltungDialog';
import { KatzenerfassungDialog } from '@/components/dialogs/KatzenerfassungDialog';
import { KundenverwaltungDialog } from '@/components/dialogs/KundenverwaltungDialog';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import {
  IconAlertCircle, IconTool, IconRefresh, IconCheck,
  IconPlus, IconPencil, IconTrash, IconCalendar, IconCat,
  IconUsers, IconCurrencyEuro, IconClipboardList, IconClock,
  IconChevronRight,
} from '@tabler/icons-react';

const APPGROUP_ID = '6a305084421e6f2b25a4a961';
const REPAIR_ENDPOINT = '/claude/build/repair';

const STATUS_COLUMNS = [
  { key: 'anfrage',      label: 'Anfrage',       color: 'bg-amber-50 border-amber-200',   badge: 'bg-amber-100 text-amber-700' },
  { key: 'bestaetigt',  label: 'Bestätigt',      color: 'bg-blue-50 border-blue-200',     badge: 'bg-blue-100 text-blue-700' },
  { key: 'laufend',     label: 'Laufend',        color: 'bg-green-50 border-green-200',   badge: 'bg-green-100 text-green-700' },
  { key: 'abgeschlossen', label: 'Abgeschlossen', color: 'bg-slate-50 border-slate-200',  badge: 'bg-slate-100 text-slate-600' },
  { key: 'storniert',   label: 'Storniert',      color: 'bg-red-50 border-red-200',       badge: 'bg-red-100 text-red-500' },
] as const;

type StatusKey = typeof STATUS_COLUMNS[number]['key'];

function statusColor(key: string | undefined): string {
  return STATUS_COLUMNS.find(c => c.key === key)?.badge ?? 'bg-muted text-muted-foreground';
}

function nightsBetween(from: string | undefined, to: string | undefined): number {
  if (!from || !to) return 0;
  const d1 = new Date(from), d2 = new Date(to);
  return Math.max(0, Math.round((d2.getTime() - d1.getTime()) / 86400000));
}

export default function DashboardOverview() {
  const {
    kundenverwaltung, katzenerfassung, zusatzleistungen, buchungsverwaltung,
    kundenverwaltungMap, katzenerfassungMap, zusatzleistungenMap,
    loading, error, fetchAll,
  } = useDashboardData();

  // State — ALL hooks before early returns
  const [buchungDialog, setBuchungDialog] = useState(false);
  const [editBuchung, setEditBuchung] = useState<EnrichedBuchungsverwaltung | null>(null);
  const [deleteBuchung, setDeleteBuchung] = useState<EnrichedBuchungsverwaltung | null>(null);
  const [katzeDialog, setKatzeDialog] = useState(false);
  const [kundeDialog, setKundeDialog] = useState(false);
  const [activeStatus, setActiveStatus] = useState<StatusKey | 'alle'>('alle');
  const [createStatusOpt, setCreateStatusOpt] = useState<{ key: string; label: string } | null>(null);

  const enrichedKatzenerfassung = enrichKatzenerfassung(katzenerfassung, { kundenverwaltungMap });
  const enrichedBuchungsverwaltung = enrichBuchungsverwaltung(buchungsverwaltung, { kundenverwaltungMap, katzenerfassungMap, zusatzleistungenMap });

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const stats = useMemo(() => {
    const active = enrichedBuchungsverwaltung.filter(b => b.fields.status?.key === 'laufend');
    const checkinToday = enrichedBuchungsverwaltung.filter(b =>
      b.fields.anreisedatum === today.toISOString().slice(0, 10)
    );
    const checkoutToday = enrichedBuchungsverwaltung.filter(b =>
      b.fields.abreisedatum === today.toISOString().slice(0, 10)
    );
    const pending = enrichedBuchungsverwaltung.filter(b => b.fields.status?.key === 'anfrage');
    return { active, checkinToday, checkoutToday, pending };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enrichedBuchungsverwaltung]);

  const columnBuchungen = useMemo(() => {
    const map = new Map<string, EnrichedBuchungsverwaltung[]>();
    STATUS_COLUMNS.forEach(c => map.set(c.key, []));
    enrichedBuchungsverwaltung.forEach(b => {
      const key = b.fields.status?.key ?? 'anfrage';
      if (map.has(key)) map.get(key)!.push(b);
    });
    return map;
  }, [enrichedBuchungsverwaltung]);

  const visibleColumns = activeStatus === 'alle'
    ? STATUS_COLUMNS
    : STATUS_COLUMNS.filter(c => c.key === activeStatus);

  if (loading) return <DashboardSkeleton />;
  if (error) return <DashboardError error={error} onRetry={fetchAll} />;

  const handleBuchungSubmit = async (fields: Parameters<typeof LivingAppsService.createBuchungsverwaltungEntry>[0]) => {
    if (editBuchung) {
      await LivingAppsService.updateBuchungsverwaltungEntry(editBuchung.record_id, fields);
    } else {
      await LivingAppsService.createBuchungsverwaltungEntry(fields);
    }
    setEditBuchung(null);
    setBuchungDialog(false);
    fetchAll();
  };

  const handleDeleteBuchung = async () => {
    if (!deleteBuchung) return;
    await LivingAppsService.deleteBuchungsverwaltungEntry(deleteBuchung.record_id);
    setDeleteBuchung(null);
    fetchAll();
  };

  const openEdit = (b: EnrichedBuchungsverwaltung) => {
    setEditBuchung(b);
    setBuchungDialog(true);
  };

  const openCreate = (statusKey?: StatusKey) => {
    setEditBuchung(null);
    if (statusKey) {
      const opt = LOOKUP_OPTIONS['buchungsverwaltung']?.['status']?.find(o => o.key === statusKey) ?? null;
      setCreateStatusOpt(opt);
    } else {
      setCreateStatusOpt(null);
    }
    setBuchungDialog(true);
  };

  const getDefaultValues = () => {
    if (editBuchung) return editBuchung.fields;
    if (createStatusOpt) return { status: createStatusOpt };
    return undefined;
  };

  return (
    <div className="space-y-6">
      {/* Workflow Navigation */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <a
          href="#/intents/neue-buchung"
          className="bg-card border border-border rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow flex items-center gap-3 border-l-4 border-l-primary overflow-hidden"
        >
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm text-foreground truncate">Neue Buchung anlegen</p>
            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">Kunde auswählen, Katze zuordnen, Zeitraum & Zusatzleistungen wählen</p>
          </div>
          <IconChevronRight size={18} className="shrink-0 text-muted-foreground" />
        </a>
        <a
          href="#/intents/check-in"
          className="bg-card border border-border rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow flex items-center gap-3 border-l-4 border-l-primary overflow-hidden"
        >
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm text-foreground truncate">Check-In & Check-Out</p>
            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">Buchung prüfen, Status ändern und Abschluss dokumentieren</p>
          </div>
          <IconChevronRight size={18} className="shrink-0 text-muted-foreground" />
        </a>
      </div>

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Katzenpension</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {today.toLocaleDateString('de-DE', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setKundeDialog(true)}>
            <IconUsers size={15} className="mr-1.5 shrink-0" />
            <span className="hidden sm:inline">Kunde</span>
          </Button>
          <Button variant="outline" size="sm" onClick={() => setKatzeDialog(true)}>
            <IconCat size={15} className="mr-1.5 shrink-0" />
            <span className="hidden sm:inline">Katze</span>
          </Button>
          <Button size="sm" onClick={() => openCreate()}>
            <IconPlus size={15} className="mr-1.5 shrink-0" />
            Neue Buchung
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title="Aktuelle Gäste"
          value={String(stats.active.length)}
          description="Buchungen laufend"
          icon={<IconCat size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Check-in heute"
          value={String(stats.checkinToday.length)}
          description="Anreisen am heutigen Tag"
          icon={<IconCalendar size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Check-out heute"
          value={String(stats.checkoutToday.length)}
          description="Abreisen am heutigen Tag"
          icon={<IconClock size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Offene Anfragen"
          value={String(stats.pending.length)}
          description="Warten auf Bestätigung"
          icon={<IconClipboardList size={18} className="text-muted-foreground" />}
        />
      </div>

      {/* Status filter tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setActiveStatus('alle')}
          className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
            activeStatus === 'alle'
              ? 'bg-primary text-primary-foreground'
              : 'bg-muted text-muted-foreground hover:bg-muted/80'
          }`}
        >
          Alle ({enrichedBuchungsverwaltung.length})
        </button>
        {STATUS_COLUMNS.map(col => (
          <button
            key={col.key}
            onClick={() => setActiveStatus(col.key)}
            className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
              activeStatus === col.key
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground hover:bg-muted/80'
            }`}
          >
            {col.label} ({columnBuchungen.get(col.key)?.length ?? 0})
          </button>
        ))}
      </div>

      {/* Kanban Board */}
      <div className={`grid gap-4 ${visibleColumns.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-5'}`}>
        {visibleColumns.map(col => {
          const cards = columnBuchungen.get(col.key) ?? [];
          return (
            <div key={col.key} className={`rounded-2xl border ${col.color} p-3 min-h-[120px]`}>
              {/* Column header */}
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${col.badge}`}>
                    {col.label}
                  </span>
                  <span className="text-xs text-muted-foreground font-medium">{cards.length}</span>
                </div>
                <button
                  onClick={() => openCreate(col.key)}
                  className="p-1 rounded-lg hover:bg-black/5 transition-colors text-muted-foreground"
                  title="Buchung hinzufügen"
                >
                  <IconPlus size={14} className="shrink-0" />
                </button>
              </div>

              {/* Cards */}
              <div className="space-y-2">
                {cards.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center py-4 italic">Keine Buchungen</p>
                )}
                {cards.map(b => {
                  const nights = nightsBetween(b.fields.anreisedatum, b.fields.abreisedatum);
                  // Compute zusatzleistungen total price
                  const zusatzIds = Array.isArray(b.fields.zusatzleistungen)
                    ? b.fields.zusatzleistungen
                    : b.fields.zusatzleistungen ? [b.fields.zusatzleistungen] : [];
                  const zusatzTotal = zusatzIds.reduce((sum, url) => {
                    const id = extractRecordId(url as string);
                    if (!id) return sum;
                    const z = zusatzleistungenMap.get(id);
                    return sum + (z?.fields.preis ?? 0);
                  }, 0);

                  return (
                    <div
                      key={b.record_id}
                      className="bg-white rounded-xl border border-white/80 shadow-sm p-3 space-y-2 hover:shadow-md transition-shadow"
                    >
                      {/* Cat + customer name */}
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <IconCat size={14} className="shrink-0 text-muted-foreground" />
                            <span className="font-semibold text-sm truncate">{b.katzeName || '—'}</span>
                          </div>
                          <div className="flex items-center gap-1.5 min-w-0 mt-0.5">
                            <IconUsers size={12} className="shrink-0 text-muted-foreground" />
                            <span className="text-xs text-muted-foreground truncate">{b.kundeName || '—'}</span>
                          </div>
                        </div>
                        <div className="flex gap-1 shrink-0">
                          <button
                            onClick={() => openEdit(b)}
                            className="p-1 rounded hover:bg-muted transition-colors text-muted-foreground"
                            title="Bearbeiten"
                          >
                            <IconPencil size={13} className="shrink-0" />
                          </button>
                          <button
                            onClick={() => setDeleteBuchung(b)}
                            className="p-1 rounded hover:bg-destructive/10 transition-colors text-muted-foreground hover:text-destructive"
                            title="Löschen"
                          >
                            <IconTrash size={13} className="shrink-0" />
                          </button>
                        </div>
                      </div>

                      {/* Dates */}
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <IconCalendar size={12} className="shrink-0" />
                        <span className="truncate">
                          {formatDate(b.fields.anreisedatum)} – {formatDate(b.fields.abreisedatum)}
                        </span>
                        {nights > 0 && (
                          <span className="ml-auto shrink-0 font-medium text-foreground">
                            {nights}N
                          </span>
                        )}
                      </div>

                      {/* Additional services + price */}
                      {(zusatzTotal > 0 || b.zusatzleistungenName) && (
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <IconCurrencyEuro size={12} className="shrink-0" />
                          <span className="truncate min-w-0">{b.zusatzleistungenName || 'Zusatzleistungen'}</span>
                          {zusatzTotal > 0 && (
                            <span className="ml-auto shrink-0 font-medium text-foreground">
                              {formatCurrency(zusatzTotal)}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Status badge */}
                      {activeStatus === 'alle' && b.fields.status && (
                        <div>
                          <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium ${statusColor(b.fields.status.key)}`}>
                            {b.fields.status.label}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Heute: Anreisen und Abreisen */}
      {(stats.checkinToday.length > 0 || stats.checkoutToday.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {stats.checkinToday.length > 0 && (
            <div className="rounded-2xl border border-green-200 bg-green-50 p-4">
              <h3 className="font-semibold text-sm text-green-800 mb-3 flex items-center gap-2">
                <IconCalendar size={15} className="shrink-0" />
                Anreisen heute ({stats.checkinToday.length})
              </h3>
              <div className="space-y-2">
                {stats.checkinToday.map(b => (
                  <div key={b.record_id} className="flex items-center gap-2 text-sm">
                    <IconCat size={14} className="shrink-0 text-green-600" />
                    <span className="font-medium truncate">{b.katzeName || '—'}</span>
                    <span className="text-muted-foreground text-xs truncate">({b.kundeName})</span>
                    <button
                      onClick={() => openEdit(b)}
                      className="ml-auto shrink-0 p-1 rounded hover:bg-green-200 transition-colors"
                    >
                      <IconPencil size={12} className="shrink-0 text-green-700" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          {stats.checkoutToday.length > 0 && (
            <div className="rounded-2xl border border-orange-200 bg-orange-50 p-4">
              <h3 className="font-semibold text-sm text-orange-800 mb-3 flex items-center gap-2">
                <IconClock size={15} className="shrink-0" />
                Abreisen heute ({stats.checkoutToday.length})
              </h3>
              <div className="space-y-2">
                {stats.checkoutToday.map(b => (
                  <div key={b.record_id} className="flex items-center gap-2 text-sm">
                    <IconCat size={14} className="shrink-0 text-orange-600" />
                    <span className="font-medium truncate">{b.katzeName || '—'}</span>
                    <span className="text-muted-foreground text-xs truncate">({b.kundeName})</span>
                    <button
                      onClick={() => openEdit(b)}
                      className="ml-auto shrink-0 p-1 rounded hover:bg-orange-200 transition-colors"
                    >
                      <IconPencil size={12} className="shrink-0 text-orange-700" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Summary stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs text-muted-foreground mb-1">Kunden gesamt</p>
          <p className="text-2xl font-bold">{kundenverwaltung.length}</p>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs text-muted-foreground mb-1">Katzen gesamt</p>
          <p className="text-2xl font-bold">{katzenerfassung.length}</p>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs text-muted-foreground mb-1">Buchungen gesamt</p>
          <p className="text-2xl font-bold">{buchungsverwaltung.length}</p>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs text-muted-foreground mb-1">Zusatzleistungen</p>
          <p className="text-2xl font-bold">{zusatzleistungen.length}</p>
        </div>
      </div>

      {/* Dialogs */}
      <BuchungsverwaltungDialog
        open={buchungDialog}
        onClose={() => { setBuchungDialog(false); setEditBuchung(null); }}
        onSubmit={handleBuchungSubmit}
        defaultValues={getDefaultValues()}
        kundenverwaltungList={kundenverwaltung}
        katzenerfassungList={katzenerfassung}
        zusatzleistungenList={zusatzleistungen}
        enablePhotoScan={AI_PHOTO_SCAN['Buchungsverwaltung']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Buchungsverwaltung']}
      />

      <KatzenerfassungDialog
        open={katzeDialog}
        onClose={() => setKatzeDialog(false)}
        onSubmit={async (fields) => { await LivingAppsService.createKatzenerfassungEntry(fields); setKatzeDialog(false); fetchAll(); }}
        defaultValues={undefined}
        kundenverwaltungList={kundenverwaltung}
        enablePhotoScan={AI_PHOTO_SCAN['Katzenerfassung']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Katzenerfassung']}
      />

      <KundenverwaltungDialog
        open={kundeDialog}
        onClose={() => setKundeDialog(false)}
        onSubmit={async (fields) => { await LivingAppsService.createKundenverwaltungEntry(fields); setKundeDialog(false); fetchAll(); }}
        defaultValues={undefined}
        enablePhotoScan={AI_PHOTO_SCAN['Kundenverwaltung']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Kundenverwaltung']}
      />

      <ConfirmDialog
        open={!!deleteBuchung}
        title="Buchung löschen"
        description={`Buchung von ${deleteBuchung?.kundeName ?? '—'} (${deleteBuchung?.katzeName ?? '—'}) wirklich löschen?`}
        onConfirm={handleDeleteBuchung}
        onClose={() => setDeleteBuchung(null)}
      />
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-64 rounded-2xl" />)}
      </div>
    </div>
  );
}

function DashboardError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const [repairing, setRepairing] = useState(false);
  const [repairStatus, setRepairStatus] = useState('');
  const [repairDone, setRepairDone] = useState(false);
  const [repairFailed, setRepairFailed] = useState(false);

  const handleRepair = async () => {
    setRepairing(true);
    setRepairStatus('Reparatur wird gestartet...');
    setRepairFailed(false);
    const errorContext = JSON.stringify({
      type: 'data_loading',
      message: error.message,
      stack: (error.stack ?? '').split('\n').slice(0, 10).join('\n'),
      url: window.location.href,
    });
    try {
      const resp = await fetch(REPAIR_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ appgroup_id: APPGROUP_ID, error_context: errorContext }),
      });
      if (!resp.ok || !resp.body) { setRepairing(false); setRepairFailed(true); return; }
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const raw of lines) {
          const line = raw.trim();
          if (!line.startsWith('data: ')) continue;
          const content = line.slice(6);
          if (content.startsWith('[STATUS]')) setRepairStatus(content.replace(/^\[STATUS]\s*/, ''));
          if (content.startsWith('[DONE]')) { setRepairDone(true); setRepairing(false); }
          if (content.startsWith('[ERROR]') && !content.includes('Dashboard-Links')) setRepairFailed(true);
        }
      }
    } catch { setRepairing(false); setRepairFailed(true); }
  };

  if (repairDone) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <div className="w-12 h-12 rounded-2xl bg-green-500/10 flex items-center justify-center">
          <IconCheck size={22} className="text-green-500" />
        </div>
        <div className="text-center">
          <h3 className="font-semibold text-foreground mb-1">Dashboard repariert</h3>
          <p className="text-sm text-muted-foreground max-w-xs">Das Problem wurde behoben. Bitte laden Sie die Seite neu.</p>
        </div>
        <Button size="sm" onClick={() => window.location.reload()}>
          <IconRefresh size={14} className="mr-1" />Neu laden
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4">
      <div className="w-12 h-12 rounded-2xl bg-destructive/10 flex items-center justify-center">
        <IconAlertCircle size={22} className="text-destructive" />
      </div>
      <div className="text-center">
        <h3 className="font-semibold text-foreground mb-1">Fehler beim Laden</h3>
        <p className="text-sm text-muted-foreground max-w-xs">
          {repairing ? repairStatus : error.message}
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={onRetry} disabled={repairing}>Erneut versuchen</Button>
        <Button size="sm" onClick={handleRepair} disabled={repairing}>
          {repairing
            ? <span className="inline-block w-3.5 h-3.5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin mr-1" />
            : <IconTool size={14} className="mr-1" />}
          {repairing ? 'Reparatur läuft...' : 'Dashboard reparieren'}
        </Button>
      </div>
      {repairFailed && <p className="text-sm text-destructive">Automatische Reparatur fehlgeschlagen. Bitte kontaktieren Sie den Support.</p>}
    </div>
  );
}
