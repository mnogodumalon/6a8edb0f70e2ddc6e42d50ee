import type { AnfragenErfassung } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';

export interface AnfragenErfassungDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: AnfragenErfassung;
}

export function AnfragenErfassungDetails({
  record,
}: AnfragenErfassungDetailsProps) {
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('anfragen_erfassung', 'betreff')} value={record.fields.betreff} format="text" />
        <RecordField label={fieldLabel('anfragen_erfassung', 'abteilung')} value={record.fields.abteilung} format="text" />
        <RecordField label={fieldLabel('anfragen_erfassung', 'kategorie')} value={record.fields.kategorie} format="pill" />
        <RecordField label={fieldLabel('anfragen_erfassung', 'prioritaet')} value={record.fields.prioritaet} format="pill" />
        <RecordField label={fieldLabel('anfragen_erfassung', 'zustaendige_person')} value={record.fields.zustaendige_person} format="text" />
        <RecordField label={fieldLabel('anfragen_erfassung', 'status')} value={record.fields.status} format="pill" />
        <RecordField label={fieldLabel('anfragen_erfassung', 'eingangsdatum')} value={record.fields.eingangsdatum} format="date" />
        <RecordField label={fieldLabel('anfragen_erfassung', 'faelligkeitsdatum')} value={record.fields.faelligkeitsdatum} format="date" />
        <RecordField label={fieldLabel('anfragen_erfassung', 'bemerkungen')} value={record.fields.bemerkungen} format="longtext" className="md:col-span-2" />
      </RecordSection>

      <RecordAttachments appId={APP_IDS.ANFRAGEN_ERFASSUNG} recordId={record.record_id} />
    </>
  );
}
