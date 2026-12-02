import { Download, WandSparkles } from 'lucide-react';
import { useRef } from 'react';
import type { Ghost } from '../../core/types';
import type { Mode, PlanItem } from '../../exorcism/types';
import { ICON_PROPS } from '../iconProps';
import { downloadText, exorcisedFileName } from '../state/download';
import type { UseExorcism } from '../state/useExorcism';
import { ChangeList } from './ChangeList';
import { DiffView } from './DiffView';
import { ExorcismSummary } from './ExorcismSummary';
import { HistoryControls } from './HistoryControls';
import { PlanItemCard } from './PlanItemCard';

export interface ExorcismPanelProps {
  exorcism: UseExorcism;
  /** The report's name of the page, for the download (`<name>-exorcised.html`). */
  targetName: string;
}

const GROUPS: ReadonlyArray<{ mode: Mode; heading: string; none: string }> = [
  { mode: 'auto', heading: 'Auto fixes', none: 'No auto fixes to apply.' },
  { mode: 'assisted', heading: 'Assisted fixes', none: 'No fixes that need your input.' },
  { mode: 'manual', heading: 'Manual guidance', none: 'Nothing to fix by hand.' },
];

function plural(n: number, one: string, many: string): string {
  return `${String(n)} ${n === 1 ? one : many}`;
}

/**
 * The Exorcism (spec 03 task 8): the plan in auto, assisted and manual groups, the two batch
 * buttons, the history controls, the summary of the last move, and the Change list, diff and
 * download once the page differs from the original.
 */
export function ExorcismPanel(props: ExorcismPanelProps) {
  const { exorcism, targetName } = props;
  const summaryRef = useRef<HTMLDivElement>(null);
  const { plan, busy } = exorcism;
  const byId = new Map<string, Ghost>((exorcism.ghosts ?? []).map((g) => [g.id, g]));
  const cardIds = new Map(
    (plan ?? []).map((item, index) => [item.ghostId, `exorcism-item-${String(index)}`]),
  );
  const autoCount = (plan ?? []).filter((item) => item.mode === 'auto').length;
  const readyCount = exorcism.readyIds.size;
  const stillHaunted = new Set(exorcism.summary?.stillHaunted ?? []);
  const changed = exorcism.source !== exorcism.original;

  const exorciseOne = (item: PlanItem): void => {
    // The card goes away while the page is audited again, so focus moves to the summary.
    if (exorcism.apply([item.ghostId])) summaryRef.current?.focus();
  };

  const batch = (label: string, enabled: boolean, run: () => boolean) => {
    const off = busy || !enabled;
    return (
      <button
        type="button"
        className={`button${label.includes('auto') ? ' button--primary' : ''}`}
        aria-disabled={off ? true : undefined}
        onClick={() => {
          if (!off) run();
        }}
      >
        <WandSparkles {...ICON_PROPS} />
        <span>{label}</span>
      </button>
    );
  };

  return (
    <section id="exorcism" className="panel exorcism" aria-labelledby="exorcism-heading">
      <h2 id="exorcism-heading">Exorcism</h2>
      <p className="exorcism__lead">
        Fixes are small attribute edits, shown before they are made, and every one can be undone.
        Text only you know, like alt text, is never written for you.
      </p>
      <ExorcismSummary
        summary={exorcism.summary}
        notice={exorcism.notice}
        pending={exorcism.pending}
        summaryRef={summaryRef}
      />
      <div className="exorcism__actions">
        <div className="button-row">
          {batch('Exorcise all auto fixes', autoCount > 0, exorcism.applyAllAuto)}
          {batch('Exorcise all ready fixes', readyCount > 0, exorcism.applyAllReady)}
        </div>
        <p className="caption">
          {plan === null
            ? 'The buttons wait for the audit of the current page.'
            : `${plural(autoCount, 'auto fix', 'auto fixes')}; ${plural(readyCount, 'fix', 'fixes')} ready, counting assisted fixes that have a valid answer.`}
        </p>
      </div>
      <HistoryControls
        canUndo={exorcism.canUndo}
        canRedo={exorcism.canRedo}
        full={exorcism.full}
        busy={busy}
        onUndo={exorcism.undoLast}
        onRedo={exorcism.redoNext}
        onReset={exorcism.resetToOriginal}
      />
      {plan === null ? (
        <p className="caption">
          {busy
            ? 'Checking the page. The plan appears when the audit finishes.'
            : 'The audit of this page did not finish, so there is no plan. Undo is still available.'}
        </p>
      ) : (
        GROUPS.map((group) => {
          const items = plan.filter((item) => item.mode === group.mode);
          const headingId = `exorcism-${group.mode}-heading`;
          return (
            <section key={group.mode} className="exorcism__group" aria-labelledby={headingId}>
              <h3 id={headingId}>
                {group.heading} ({items.length})
              </h3>
              {items.length === 0 ? (
                <p className="caption">{group.none}</p>
              ) : (
                <ol className="plan-list">
                  {items.map((item) => {
                    const ghost = byId.get(item.ghostId);
                    const cardId = cardIds.get(item.ghostId);
                    if (ghost === undefined || cardId === undefined) return null;
                    return (
                      <PlanItemCard
                        key={cardId}
                        item={item}
                        ghost={ghost}
                        cardId={cardId}
                        busy={busy}
                        stillHaunted={stillHaunted.has(item.ghostId)}
                        autoPreview={exorcism.autoPreviews.get(item.ghostId) ?? null}
                        preview={(input) => exorcism.preview(item, input)}
                        onInput={(input) => {
                          exorcism.setInput(item.ghostId, input);
                        }}
                        onExorcise={() => {
                          exorciseOne(item);
                        }}
                      />
                    );
                  })}
                </ol>
              )}
            </section>
          );
        })
      )}
      <section className="exorcism__group" aria-labelledby="exorcism-changes-heading">
        <h3 id="exorcism-changes-heading">Changes</h3>
        {!changed ? (
          <p className="caption">No changes yet. Exorcise a fix to see the diff here.</p>
        ) : (
          <>
            {exorcism.last !== null && (
              <ChangeList
                changes={exorcism.last.changes}
                ghosts={exorcism.last.ghosts}
                cardIdFor={(id) => cardIds.get(id) ?? null}
              />
            )}
            <DiffView before={exorcism.original} after={exorcism.source} />
            <div className="button-row">
              <button
                type="button"
                className="button"
                onClick={() => {
                  downloadText(exorcisedFileName(targetName), exorcism.source, 'text/html');
                }}
              >
                <Download {...ICON_PROPS} />
                <span>Download fixed HTML</span>
              </button>
            </div>
            <p className="caption">
              The file is the page as it was audited, with these fixes. Anything the Sanitizer
              removed, such as scripts, is not in it.
            </p>
          </>
        )}
      </section>
    </section>
  );
}
