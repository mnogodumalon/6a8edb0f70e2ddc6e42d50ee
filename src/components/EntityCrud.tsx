/**
 * EntityCrud — pre-generated CRUD + overlay plumbing for the dashboard.
 * Compose it; NEVER re-roll dialog state, submit handlers, an overlay stack
 * or a RecordOverlayHost in the page — this file owns all of it.
 *
 * API at a glance:
 *   const data = useDashboardData();
 *   const crud = useEntityCrud(data, {
 *     // optional — the ONE semantic slot on the overlay: the record's next
 *     // workflow step. Return undefined for types without one.
 *     footer: (top) => top.type === 'anfragenErfassung'
 *       ? { label: …, onClick: () => … }
 *       : undefined,
 *   });
 *
 *   `top.type` is the SAME camelCase key as `crud.<entity>` — one spelling
 *   per entity, everywhere in this API.
 *   …
 *   crud.anfragenErfassung.openCreate({ …defaults })   // create dialog, prefilled — defaults are
 *                                       // shape-tolerant: bare lookup keys / record ids are fine
 *   crud.anfragenErfassung.openEdit(record)            // edit dialog (recordId + defaults wired)
 *   crud.anfragenErfassung.openDetail(record)          // record overlay — pass the RAW record,
 *                                       // enrichment is resolved inside
 *   crud.overlay                         // RecordOverlayStack<OverlayItem> for drills:
 *                                       // push / pop / replace / close
 *   crud.enriched.anfragenErfassung              // the display-ready array for EVERY entity —
 *                                       // Enriched* where relations exist, the raw array
 *                                       // otherwise. Reuse these; never call enrich*()
 *                                       // in the page, and never guess which entity has
 *                                       // one: they all do.
 *   {crud.surfaces}                      // render ONCE at the end of the page JSX:
 *                                       // all entity dialogs + the overlay host
 *
 * Built in (do NOT re-implement): optimistic update + Rückgängig counter-write
 * on edit, fetchAll-on-error, edit-from-overlay, and per-entity overlay bodies
 * (RecordHeader + <{Entity}Details> with every relation reachable and the
 * contextual "+" prefilled). Drag writes (onEventDrop/onCardMove) stay YOURS:
 * optimistic setter first, PATCH in background, undoToast with counter-write.
 *
 * Overlay content per entity (the host renders these — you never compose
 * Details blocks yourself):
 *   anfragen_erfassung: betreff, abteilung, kategorie, prioritaet, zustaendige_person, status, eingangsdatum, faelligkeitsdatum, …
 */
import { useState, type ReactNode } from 'react';
import type { AnfragenErfassung } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';
import { useDashboardData } from '@/hooks/useDashboardData';
import {
  useRecordOverlayStack, RecordOverlayHost, RecordHeader,
  type RecordOverlayStack,
} from '@/components/widgets/RecordView';
import { AnfragenErfassungDialog, type AnfragenErfassungDialogDefaults } from '@/components/dialogs/AnfragenErfassungDialog';
import { AnfragenErfassungDetails } from '@/components/details/AnfragenErfassungDetails';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import { t, appLabel } from '@/i18n';
import { undoToast } from '@/lib/polish';
import { formatDate } from '@/lib/formatters';

// The overlay union — one branch per entity, `record` typed the way the data
// flows: Enriched* where enrichment exists, the raw record type otherwise.
// The host resolves enrichment itself; pages pass raw records everywhere.
export type OverlayItem =
  | { type: 'anfragenErfassung'; record: AnfragenErfassung };

/** The useDashboardData() return — pass it in, never re-fetch inside. */
export type EntityCrudData = ReturnType<typeof useDashboardData>;

export interface EntityCrudOptions {
  /** Per-type overlay footer — the record's next workflow step. */
  footer?: (top: OverlayItem) => ReactNode | { label: ReactNode; onClick: () => void } | undefined;
  placement?: 'side' | 'center';
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export interface EntityCrudApi<TRecord, TDefaults> {
  /** Open the create dialog, optionally prefilled (shape-tolerant defaults). */
  openCreate: (defaults?: TDefaults) => void;
  /** Open the edit dialog for a record (recordId + defaults are wired). */
  openEdit: (record: TRecord) => void;
  /** Open the record overlay (raw record is fine — enrichment resolved inside). */
  openDetail: (record: TRecord) => void;
}

export interface EntityCrud {
  /** The overlay stack for drills: push / pop / replace / close. */
  overlay: RecordOverlayStack<OverlayItem>;
  /** Render ONCE at the end of the page JSX — all dialogs + the overlay host. */
  surfaces: ReactNode;
  anfragenErfassung: EntityCrudApi<AnfragenErfassung, AnfragenErfassungDialogDefaults>;
  /** The display-ready array per entity: Enriched* where an enrich function
   *  exists, the raw array otherwise. One key per entity so no page has to
   *  know which is which. Reuse these; never re-enrich in the page. */
  enriched: { anfragenErfassung: AnfragenErfassung[] };
}

export function useEntityCrud(data: EntityCrudData, options?: EntityCrudOptions): EntityCrud {
  const overlay = useRecordOverlayStack<OverlayItem>();
  const [anfragenErfassungDialog, setAnfragenErfassungDialog] = useState<{ defaults?: AnfragenErfassungDialogDefaults; editing?: AnfragenErfassung } | null>(null);

  function detailAnfragenErfassung(record: AnfragenErfassung, push = false) {
    const item: OverlayItem = { type: 'anfragenErfassung', record };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitAnfragenErfassung(fields: AnfragenErfassung['fields']) {
    const editing = anfragenErfassungDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setAnfragenErfassung(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateAnfragenErfassungEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('anfragen_erfassung')} — ${t('crud_updated')}`, async () => {
        data.setAnfragenErfassung(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateAnfragenErfassungEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
    } else {
      await LivingAppsService.createAnfragenErfassungEntry(fields);
      undoToast(`${appLabel('anfragen_erfassung')} — ${t('crud_created')}`);
      data.fetchAll();
    }
  }

  const surfaces = (
    <>
      <AnfragenErfassungDialog
        open={anfragenErfassungDialog !== null}
        onClose={() => setAnfragenErfassungDialog(null)}
        onSubmit={submitAnfragenErfassung}
        defaultValues={anfragenErfassungDialog?.defaults}
        recordId={anfragenErfassungDialog?.editing?.record_id}
        enablePhotoScan={AI_PHOTO_SCAN['AnfragenErfassung']}
        enablePhotoLocation={AI_PHOTO_LOCATION['AnfragenErfassung']}
      />
      <RecordOverlayHost
        overlay={overlay}
        placement={options?.placement}
        size={options?.size}
        footer={options?.footer}
        render={(top) => {
          if (top.type === 'anfragenErfassung') {
            return (
              <>
                <RecordHeader title={top.record.fields.betreff ?? appLabel('anfragen_erfassung')} subtitle={top.record.fields.eingangsdatum ? formatDate(top.record.fields.eingangsdatum) : undefined} />
                <AnfragenErfassungDetails
                  record={top.record}
                />
              </>
            );
          }
          return null;
        }}
        onEdit={(top) => {
          overlay.close();
          if (top.type === 'anfragenErfassung') setAnfragenErfassungDialog({ editing: top.record, defaults: top.record.fields });
        }}
      />
    </>
  );

  return {
    overlay,
    surfaces,
    anfragenErfassung: {
      openCreate: (defaults?: AnfragenErfassungDialogDefaults) => setAnfragenErfassungDialog({ defaults }),
      openEdit: (record: AnfragenErfassung) => setAnfragenErfassungDialog({ editing: record, defaults: record.fields }),
      openDetail: (record: AnfragenErfassung) => detailAnfragenErfassung(record, false),
    },
    enriched: { anfragenErfassung: data.anfragenErfassung },
  };
}
