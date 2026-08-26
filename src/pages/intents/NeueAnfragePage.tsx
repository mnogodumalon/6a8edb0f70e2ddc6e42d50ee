/**
 * Neue Anfrage — 3-Schritt-Wizard.
 * Steps: 1) Anfrage-Details erfassen (Betreff, Abteilung, Kategorie, Eingangsdatum)
 *        → 2) Zuweisung & Fälligkeit (Priorität, Zuständige Person, Fälligkeitsdatum, Bemerkungen)
 *        → 3) Bestätigung & Anlegen.
 * Reads: — (keine Datensatz-Auswahl nötig).
 * Writes: anfragen_erfassung (createAnfragenErfassungEntry).
 * Composes: IntentWizardShell.
 */
import { useState } from 'react';
import { format } from 'date-fns';
import { IntentWizardShell } from '@/components/blocks/IntentWizardShell';
import { useDashboardData } from '@/hooks/useDashboardData';
import { LivingAppsService } from '@/services/livingAppsService';
import { LOOKUP_OPTIONS } from '@/types/app';
import { tx } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  IconCheck,
  IconAlertCircle,
  IconUser,
  IconCalendar,
  IconTag,
  IconBuilding,
  IconFileText,
  IconFlag,
} from '@tabler/icons-react';

const KATEGORIE_OPTIONS = LOOKUP_OPTIONS['anfragen_erfassung']?.['kategorie'] ?? [];
const PRIORITAET_OPTIONS = LOOKUP_OPTIONS['anfragen_erfassung']?.['prioritaet'] ?? [];

export default function NeueAnfragePage() {
  const { loading, error, fetchAll } = useDashboardData();

  // Step state
  const [step, setStep] = useState(1);

  // Step 1 fields
  const [betreff, setBetreff] = useState('');
  const [abteilung, setAbteilung] = useState('');
  const [kategorie, setKategorie] = useState('');
  const [eingangsdatum, setEingangsdatum] = useState(format(new Date(), 'yyyy-MM-dd'));

  // Step 2 fields
  const [prioritaet, setPrioriaet] = useState('');
  const [zustaendigePerson, setZustaendigePerson] = useState('');
  const [faelligkeitsdatum, setFaelligkeitsdatum] = useState('');
  const [bemerkungen, setBemerkungen] = useState('');

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  const canProceedStep1 = betreff.trim() !== '' && abteilung.trim() !== '' && kategorie !== '' && eingangsdatum !== '';
  const canProceedStep2 = prioritaet !== '' && zustaendigePerson.trim() !== '';

  const handleSubmit = async () => {
    if (createdId) return; // idempotency guard — don't re-create on retry
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await LivingAppsService.createAnfragenErfassungEntry({
        betreff,
        abteilung,
        kategorie,
        prioritaet,
        zustaendige_person: zustaendigePerson,
        status: 'neu',
        eingangsdatum,
        faelligkeitsdatum: faelligkeitsdatum || undefined,
        bemerkungen: bemerkungen || undefined,
      });
      setCreatedId(result.record_id);
      fetchAll();
    } catch {
      setSubmitError(tx('Die Anfrage konnte nicht angelegt werden. Bitte erneut versuchen.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setBetreff('');
    setAbteilung('');
    setKategorie('');
    setEingangsdatum(format(new Date(), 'yyyy-MM-dd'));
    setPrioriaet('');
    setZustaendigePerson('');
    setFaelligkeitsdatum('');
    setBemerkungen('');
    setSubmitError(null);
    setCreatedId(null);
    setStep(1);
  };

  const kategorieLabel = KATEGORIE_OPTIONS.find(o => o.key === kategorie)?.label ?? kategorie;
  const prioritaetLabel = PRIORITAET_OPTIONS.find(o => o.key === prioritaet)?.label ?? prioritaet;

  return (
    <IntentWizardShell
      title={tx('Neue Anfrage')}
      subtitle={tx('Anfrage Schritt für Schritt erfassen und anlegen')}
      steps={[
        { label: tx('Anfrage-Details') },
        { label: tx('Zuweisung & Fälligkeit') },
        { label: tx('Bestätigung') },
      ]}
      currentStep={step}
      onStepChange={setStep}
      loading={loading}
      error={error}
      onRetry={fetchAll}
    >
      {/* Step 1: Anfrage-Details */}
      {step === 1 && (
        <div className="space-y-6">
          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5 text-sm font-medium">
                <IconFileText size={15} className="shrink-0 text-muted-foreground" />
                {tx('Betreff')} <span className="text-destructive">*</span>
              </Label>
              <Input
                value={betreff}
                onChange={e => setBetreff(e.target.value)}
                placeholder={tx('Worum geht es bei dieser Anfrage?')}
              />
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-1.5 text-sm font-medium">
                <IconBuilding size={15} className="shrink-0 text-muted-foreground" />
                {tx('Abteilung')} <span className="text-destructive">*</span>
              </Label>
              <Input
                value={abteilung}
                onChange={e => setAbteilung(e.target.value)}
                placeholder={tx('Welche Abteilung stellt die Anfrage?')}
              />
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-1.5 text-sm font-medium">
                <IconTag size={15} className="shrink-0 text-muted-foreground" />
                {tx('Kategorie')} <span className="text-destructive">*</span>
              </Label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {KATEGORIE_OPTIONS.map(opt => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setKategorie(opt.key)}
                    className={`rounded-xl border px-3 py-2.5 text-sm font-medium text-left transition-colors ${
                      kategorie === opt.key
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-card text-foreground hover:bg-secondary'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-1.5 text-sm font-medium">
                <IconCalendar size={15} className="shrink-0 text-muted-foreground" />
                {tx('Eingangsdatum')} <span className="text-destructive">*</span>
              </Label>
              <Input
                type="date"
                value={eingangsdatum}
                onChange={e => setEingangsdatum(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              disabled={!canProceedStep1}
              onClick={() => setStep(2)}
            >
              {tx('Weiter zu Schritt 2')}
            </Button>
          </div>
        </div>
      )}

      {/* Step 2: Zuweisung & Fälligkeit */}
      {step === 2 && (
        <div className="space-y-6">
          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5 text-sm font-medium">
                <IconFlag size={15} className="shrink-0 text-muted-foreground" />
                {tx('Priorität')} <span className="text-destructive">*</span>
              </Label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PRIORITAET_OPTIONS.map(opt => {
                  const colorMap: Record<string, string> = {
                    niedrig: 'border-emerald-500 bg-emerald-50 text-emerald-700',
                    mittel: 'border-amber-400 bg-amber-50 text-amber-700',
                    hoch: 'border-orange-500 bg-orange-50 text-orange-700',
                    dringend: 'border-red-500 bg-red-50 text-red-700',
                  };
                  const activeColor = colorMap[opt.key] ?? 'border-primary bg-primary/10 text-primary';
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setPrioriaet(opt.key)}
                      className={`rounded-xl border px-3 py-2.5 text-sm font-medium text-left transition-colors ${
                        prioritaet === opt.key
                          ? activeColor
                          : 'border-border bg-card text-foreground hover:bg-secondary'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-1.5 text-sm font-medium">
                <IconUser size={15} className="shrink-0 text-muted-foreground" />
                {tx('Zuständige Person')} <span className="text-destructive">*</span>
              </Label>
              <Input
                value={zustaendigePerson}
                onChange={e => setZustaendigePerson(e.target.value)}
                placeholder={tx('Name der zuständigen Person')}
              />
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-1.5 text-sm font-medium">
                <IconCalendar size={15} className="shrink-0 text-muted-foreground" />
                {tx('Fälligkeitsdatum')}
              </Label>
              <Input
                type="date"
                value={faelligkeitsdatum}
                onChange={e => setFaelligkeitsdatum(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-1.5 text-sm font-medium">
                <IconFileText size={15} className="shrink-0 text-muted-foreground" />
                {tx('Bemerkungen')}
              </Label>
              <Textarea
                value={bemerkungen}
                onChange={e => setBemerkungen(e.target.value)}
                placeholder={tx('Optionale Hinweise oder Anmerkungen zur Anfrage')}
                rows={3}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <Button variant="outline" onClick={() => setStep(1)}>
              {tx('Zurück')}
            </Button>
            <Button
              disabled={!canProceedStep2}
              onClick={() => setStep(3)}
            >
              {tx('Weiter zur Bestätigung')}
            </Button>
          </div>
        </div>
      )}

      {/* Step 3: Bestätigung */}
      {step === 3 && (
        <div className="space-y-6">
          {createdId ? (
            /* Success state */
            <div className="flex flex-col items-center gap-4 py-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100">
                <IconCheck size={28} className="text-emerald-600" />
              </div>
              <div className="space-y-1">
                <p className="text-lg font-semibold text-foreground">{tx('Anfrage wurde angelegt')}</p>
                <p className="text-sm text-muted-foreground">{tx('Die Anfrage wurde erfolgreich gespeichert.')}</p>
              </div>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <Button variant="outline" onClick={handleReset}>
                  {tx('Neue Anfrage anlegen')}
                </Button>
                <a href="#/">
                  <Button>{tx('Zurück zum Dashboard')}</Button>
                </a>
              </div>
            </div>
          ) : (
            <>
              {/* Summary */}
              <div className="rounded-2xl border bg-card p-5 space-y-4">
                <h3 className="font-semibold text-foreground">{tx('Zusammenfassung')}</h3>
                <dl className="space-y-3 text-sm">
                  <div className="flex gap-3">
                    <IconFileText size={15} className="mt-0.5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">{tx('Betreff')}</dt>
                      <dd className="font-medium text-foreground truncate">{betreff}</dd>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <IconBuilding size={15} className="mt-0.5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">{tx('Abteilung')}</dt>
                      <dd className="font-medium text-foreground truncate">{abteilung}</dd>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <IconTag size={15} className="mt-0.5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">{tx('Kategorie')}</dt>
                      <dd className="font-medium text-foreground">{kategorieLabel}</dd>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <IconCalendar size={15} className="mt-0.5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">{tx('Eingangsdatum')}</dt>
                      <dd className="font-medium text-foreground">{eingangsdatum}</dd>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <IconFlag size={15} className="mt-0.5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">{tx('Priorität')}</dt>
                      <dd className="font-medium text-foreground">{prioritaetLabel}</dd>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <IconUser size={15} className="mt-0.5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">{tx('Zuständige Person')}</dt>
                      <dd className="font-medium text-foreground truncate">{zustaendigePerson}</dd>
                    </div>
                  </div>
                  {faelligkeitsdatum && (
                    <div className="flex gap-3">
                      <IconCalendar size={15} className="mt-0.5 shrink-0 text-muted-foreground" />
                      <div className="min-w-0">
                        <dt className="text-muted-foreground">{tx('Fälligkeitsdatum')}</dt>
                        <dd className="font-medium text-foreground">{faelligkeitsdatum}</dd>
                      </div>
                    </div>
                  )}
                  {bemerkungen && (
                    <div className="flex gap-3">
                      <IconFileText size={15} className="mt-0.5 shrink-0 text-muted-foreground" />
                      <div className="min-w-0">
                        <dt className="text-muted-foreground">{tx('Bemerkungen')}</dt>
                        <dd className="text-foreground whitespace-pre-line">{bemerkungen}</dd>
                      </div>
                    </div>
                  )}
                </dl>
              </div>

              {/* Status badge */}
              <div className="flex items-center gap-2 rounded-xl bg-secondary px-3 py-2 text-sm text-muted-foreground">
                <IconAlertCircle size={15} className="shrink-0" />
                {tx('Die Anfrage wird mit Status „Neu" angelegt.')}
              </div>

              {submitError && (
                <p className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {submitError}
                </p>
              )}

              <div className="flex items-center justify-between gap-3">
                <Button variant="outline" onClick={() => setStep(2)} disabled={submitting}>
                  {tx('Zurück')}
                </Button>
                <Button onClick={handleSubmit} disabled={submitting}>
                  {submitting ? tx('Wird angelegt …') : tx('Anfrage anlegen')}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </IntentWizardShell>
  );
}
