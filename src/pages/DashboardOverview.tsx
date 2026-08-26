import { useMemo, useState } from 'react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import { APP_IDS, LOOKUP_OPTIONS, lookupOption } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';
import { lookupKey } from '@/lib/formatters';
import { formatDate } from '@/lib/formatters';
import { tx, appLabel } from '@/i18n';
import { useClock, gruss, namen, undoToast } from '@/lib/polish';
import { DashboardGrid } from '@/components/DashboardGrid';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { WorkList } from '@/components/WorkList';
import { HeroBanner } from '@/components/HeroBanner';
import { KanbanWidget, type KanbanCard, type KanbanColumn, type KanbanTone } from '@/components/widgets/KanbanWidget';
import type { AnfragenErfassung } from '@/types/app';
import { ChartWidget, type ChartRow } from '@/components/widgets/ChartWidget';
import { IconPlus, IconAlertTriangle, IconClock, IconChartBar } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { format } from 'date-fns';

function toneForPriority(prio: string | undefined): KanbanTone {
  if (prio === 'dringend') return 'destructive';
  if (prio === 'hoch') return 'warning';
  if (prio === 'mittel') return 'primary';
  return 'default';
}

export default function DashboardOverview({ data }: { data: DashboardData }) {
  const { anfragenErfassung, setAnfragenErfassung, fetchAll } = data;

  const crud = useEntityCrud(data, {
    footer: (top) =>
      top.type === 'anfragenErfassung'
        ? (() => {
            const statusKey = lookupKey(top.record.fields.status);
            const nextMap: Record<string, string> = {
              neu: 'in_arbeit',
              in_arbeit: 'wartet_auf_rueckmeldung',
              wartet_auf_rueckmeldung: 'erledigt',
            };
            const next = nextMap[statusKey ?? ''];
            if (!next) return undefined;
            const nextLabel = LOOKUP_OPTIONS['anfragen_erfassung']?.['status']?.find(o => o.key === next)?.label ?? next;
            return {
              label: tx`Weiter: ${nextLabel}`,
              onClick: () => advanceStatus(top.record.record_id, next, top.record.fields.status ? lookupKey(top.record.fields.status) ?? '' : ''),
            };
          })()
        : undefined,
  });

  const clock = useClock();
  const today = format(clock, 'yyyy-MM-dd');

  // Advance status helper — used by banner, work list and overlay footer
  const advanceStatus = (id: string, newStatus: string, oldStatus: string) => {
    const snapshot = anfragenErfassung.map(r => ({ ...r, fields: { ...r.fields } }));
    setAnfragenErfassung(prev =>
      prev.map(r =>
        r.record_id === id
          ? { ...r, fields: { ...r.fields, status: lookupOption('anfragen_erfassung', 'status', newStatus) } }
          : r,
      ),
    );
    const newLabel = LOOKUP_OPTIONS['anfragen_erfassung']?.['status']?.find(o => o.key === newStatus)?.label ?? newStatus;
    void LivingAppsService.updateAnfragenErfassungEntry(id, { status: newStatus })
      .then(() => {
        undoToast(tx`Status → ${newLabel}`, () => {
          setAnfragenErfassung(snapshot);
          void LivingAppsService.updateAnfragenErfassungEntry(id, { status: oldStatus }).catch(() => fetchAll());
        });
      })
      .catch(() => fetchAll());
  };

  // Columns for kanban (inside component body — locale-aware getter)
  const columns = useMemo<KanbanColumn[]>(
    () => (LOOKUP_OPTIONS['anfragen_erfassung']?.['status'] ?? []).map(o => ({ key: o.key, label: o.label })),
    [],
  );

  // Cards for kanban
  const cards = useMemo<KanbanCard[]>(
    () =>
      anfragenErfassung
        .slice()
        .sort((a, b) => {
          // Dringend first, then by Eingangsdatum
          const pOrder: Record<string, number> = { dringend: 0, hoch: 1, mittel: 2, niedrig: 3 };
          const pa = pOrder[lookupKey(a.fields.prioritaet) ?? ''] ?? 4;
          const pb = pOrder[lookupKey(b.fields.prioritaet) ?? ''] ?? 4;
          if (pa !== pb) return pa - pb;
          return (b.fields.eingangsdatum ?? '').localeCompare(a.fields.eingangsdatum ?? '');
        })
        .map(r => {
          const status = lookupKey(r.fields.status) ?? 'neu';
          const prio = lookupKey(r.fields.prioritaet);
          return {
            id: `anfrage:${r.record_id}`,
            column: status,
            title: r.fields.betreff ?? tx('Ohne Betreff'),
            subtitle: r.fields.abteilung
              ? `${r.fields.abteilung}${r.fields.faelligkeitsdatum ? ` · ${formatDate(r.fields.faelligkeitsdatum)}` : ''}`
              : r.fields.faelligkeitsdatum ? formatDate(r.fields.faelligkeitsdatum) : undefined,
            tone: toneForPriority(prio),
          };
        }),
    [anfragenErfassung],
  );

  // Card move handler
  const moveCard = async (cardId: string, newColumn: string) => {
    const rid = cardId.split(':')[1];
    if (!rid) return;
    const record = anfragenErfassung.find(r => r.record_id === rid);
    if (!record) return;
    const oldKey = lookupKey(record.fields.status) ?? '';
    setAnfragenErfassung(prev =>
      prev.map(r =>
        r.record_id === rid
          ? { ...r, fields: { ...r.fields, status: lookupOption('anfragen_erfassung', 'status', newColumn) } }
          : r,
      ),
    );
    const newLabel = columns.find(c => c.key === newColumn)?.label ?? newColumn;
    void LivingAppsService.updateAnfragenErfassungEntry(rid, { status: newColumn })
      .then(() => {
        undoToast(tx`Status → ${newLabel}`, () => {
          setAnfragenErfassung(prev =>
            prev.map(r =>
              r.record_id === rid
                ? { ...r, fields: { ...r.fields, status: lookupOption('anfragen_erfassung', 'status', oldKey) } }
                : r,
            ),
          );
          void LivingAppsService.updateAnfragenErfassungEntry(rid, { status: oldKey }).catch(() => fetchAll());
        });
      })
      .catch(() => fetchAll());
  };

  // KPIs
  const offene = useMemo(
    () => anfragenErfassung.filter(r => lookupKey(r.fields.status) !== 'erledigt'),
    [anfragenErfassung],
  );
  const dringende = useMemo(
    () => offene.filter(r => lookupKey(r.fields.prioritaet) === 'dringend'),
    [offene],
  );
  const überfällige = useMemo(
    () => offene.filter(r => r.fields.faelligkeitsdatum && r.fields.faelligkeitsdatum < today),
    [offene, today],
  );
  const inArbeit = useMemo(
    () => anfragenErfassung.filter(r => lookupKey(r.fields.status) === 'in_arbeit'),
    [anfragenErfassung],
  );
  const neuAnfragen = useMemo(
    () => anfragenErfassung.filter(r => lookupKey(r.fields.status) === 'neu'),
    [anfragenErfassung],
  );

  // Filter state — workList filter axis
  const [filterStatus, setFilterStatus] = useState<string | null>(null);

  // WorkList: überfällig + dringend (distinct axis: urgency, not status column)
  const workListItems = useMemo(() => {
    const urgent = überfällige.length > 0
      ? überfällige
      : dringende.slice(0, 8);
    return urgent
      .slice(0, 8)
      .map(r => {
        const isOverdue = r.fields.faelligkeitsdatum && r.fields.faelligkeitsdatum < today;
        const statusKey = lookupKey(r.fields.status) ?? '';
        const nextMap: Record<string, string> = {
          neu: 'in_arbeit',
          in_arbeit: 'wartet_auf_rueckmeldung',
          wartet_auf_rueckmeldung: 'erledigt',
        };
        const next = nextMap[statusKey];
        const nextLabel = next
          ? LOOKUP_OPTIONS['anfragen_erfassung']?.['status']?.find(o => o.key === next)?.label ?? next
          : null;
        return {
          id: r.record_id,
          title: r.fields.betreff ?? tx('Ohne Betreff'),
          secondLine: (
            <span className="flex flex-wrap items-center gap-x-2 min-w-0">
              {isOverdue ? (
                <span className="font-medium text-destructive">{tx('Überfällig')}</span>
              ) : (
                <span className="font-medium text-amber-600">{tx('Dringend')}</span>
              )}
              {r.fields.faelligkeitsdatum && (
                <span className="text-muted-foreground truncate">· {formatDate(r.fields.faelligkeitsdatum)}</span>
              )}
              {r.fields.abteilung && (
                <span className="text-muted-foreground truncate">· {r.fields.abteilung}</span>
              )}
            </span>
          ),
          action: next && nextLabel
            ? { label: `→ ${nextLabel}`, onClick: () => advanceStatus(r.record_id, next, statusKey) }
            : undefined,
        };
      });
  }, [überfällige, dringende, today, columns]);

  // ChartWidget rows — Kategorie-Verteilung
  const chartRows = useMemo<ChartRow<AnfragenErfassung>[]>(
    () =>
      anfragenErfassung
        .filter(r => filterStatus === null || lookupKey(r.fields.status) === filterStatus)
        .map(r => ({ id: `anfrage:${r.record_id}`, data: r })),
    [anfragenErfassung, filterStatus],
  );

  // Greeting context line
  const contextLine = useMemo(() => {
    if (anfragenErfassung.length === 0) return tx('Noch keine Anfragen erfasst — fang gleich an!');
    if (überfällige.length > 0) {
      const names = namen(überfällige.map(r => r.fields.abteilung ?? r.fields.betreff ?? '').filter(Boolean));
      return tx`${names} – Fälligkeit überschritten.`;
    }
    if (dringende.length > 0) {
      return tx`${dringende.length} dringende Anfragen warten auf Bearbeitung.`;
    }
    const today_count = anfragenErfassung.filter(r => r.fields.eingangsdatum === today).length;
    if (today_count > 0) return tx`${today_count} neue Anfragen heute eingegangen.`;
    return tx`${inArbeit.length} Anfragen in Bearbeitung, ${neuAnfragen.length} neu.`;
  }, [anfragenErfassung, überfällige, dringende, inArbeit, neuAnfragen, today]);

  // Hero banner: only if there are overdue items
  const heroBanner = überfällige.length > 0 && (
    <HeroBanner
      icon={<IconAlertTriangle size={18} />}
      action={{
        label: tx('In Arbeit setzen'),
        onClick: () => advanceStatus(überfällige[0].record_id, 'in_arbeit', lookupKey(überfällige[0].fields.status) ?? 'neu'),
      }}
    >
      {(() => {
        const names = namen(überfällige.map(r => r.fields.abteilung ?? r.fields.betreff ?? '').filter(Boolean));
        return <>{tx`${names} – ${überfällige.length} überfällige Anfragen.`}</>
      })()}
    </HeroBanner>
  );

  // Empty state
  if (anfragenErfassung.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{gruss(clock)}</h1>
          <p className="text-muted-foreground mt-1">{tx('Noch keine Anfragen — erfasse die erste!')}</p>
        </div>
        <div className="flex flex-col items-center justify-center py-20 gap-4 rounded-xl border border-dashed bg-muted/30">
          <IconChartBar size={48} className="text-muted-foreground" strokeWidth={1.5} />
          <div className="text-center">
            <p className="font-semibold text-lg">{tx('Anfragen-Cockpit')}</p>
            <p className="text-muted-foreground text-sm max-w-xs mt-1">
              {tx('Alle Anfragen des Innendienstes an einem Ort — nach Status, Priorität und Fälligkeit.')}
            </p>
          </div>
          <Button onClick={() => crud.anfragenErfassung.openCreate({ status: 'neu' })}>
            <IconPlus size={16} className="shrink-0 mr-1" />
            {tx('Erste Anfrage erfassen')}
          </Button>
        </div>
        {crud.surfaces}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{gruss(clock)}</h1>
          <p className="text-muted-foreground mt-1 text-sm">{contextLine}</p>
        </div>
        <Button
          className="shrink-0"
          onClick={() => crud.anfragenErfassung.openCreate({ status: 'neu', eingangsdatum: today })}
        >
          <IconPlus size={16} className="shrink-0 mr-1" />
          {tx('Neue Anfrage')}
        </Button>
      </div>

      <DashboardGrid
        variant="wide"
        hero={heroBanner}
        kpis={
          <StatStrip>
            <StatStripItem
              title={tx('Gesamt offen')}
              value={offene.length}
              icon={<IconClock size={14} className="shrink-0" />}
              tone="default"
            />
            <StatStripItem
              title={tx('Neu')}
              value={neuAnfragen.length}
              tone={neuAnfragen.length > 5 ? 'warning' : 'default'}
              onClick={() => setFilterStatus(f => f === 'neu' ? null : 'neu')}
              active={filterStatus === 'neu'}
            />
            <StatStripItem
              title={tx('In Arbeit')}
              value={inArbeit.length}
              tone={inArbeit.length > 0 ? 'primary' : 'default'}
              onClick={() => setFilterStatus(f => f === 'in_arbeit' ? null : 'in_arbeit')}
              active={filterStatus === 'in_arbeit'}
            />
            <StatStripItem
              title={tx('Dringend')}
              value={dringende.length}
              tone={dringende.length > 0 ? 'destructive' : 'default'}
            />
            <StatStripItem
              title={tx('Überfällig')}
              value={überfällige.length}
              tone={überfällige.length > 0 ? 'destructive' : 'default'}
            />
          </StatStrip>
        }
        primary={
          <KanbanWidget
            cards={cards}
            columns={columns}
            defaultCollapsed={['erledigt']}
            onCardClick={card => {
              const rid = card.id.split(':')[1];
              const rec = anfragenErfassung.find(r => r.record_id === rid);
              if (rec) crud.anfragenErfassung.openDetail(rec);
            }}
            onCardMove={moveCard}
            onAddCard={column => crud.anfragenErfassung.openCreate({ status: column, eingangsdatum: today })}
          />
        }
        aside={
          <>
            <WorkList
              title={überfällige.length > 0 ? tx('Überfällig') : tx('Dringend')}
              items={workListItems}
              onItemClick={id => {
                const rec = anfragenErfassung.find(r => r.record_id === id);
                if (rec) crud.anfragenErfassung.openDetail(rec);
              }}
              empty={{
                text: tx('Keine dringenden Anfragen — alles im Zeitplan.'),
                action: {
                  label: tx('Neue Anfrage'),
                  onClick: () => crud.anfragenErfassung.openCreate({ status: 'neu', eingangsdatum: today }),
                },
              }}
            />
            <ChartWidget
              title={tx('Anfragen nach Kategorie')}
              rows={chartRows}
              dimension={{
                kind: 'category',
                accessor: r => r.data.fields.kategorie,
              }}
            />
          </>
        }
      />
      {crud.surfaces}
    </div>
  );
}
