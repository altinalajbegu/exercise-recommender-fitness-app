import type { ActivationLevel } from '@/types';
import { MUSCLE_LABEL } from '@/data/muscles';
import type { MuscleGroup } from '@/lib/goals';
import { groupDetail } from '@/lib/coverage';
import type { SetLog } from '@/lib/volume';

/** The more directly an exercise trains the muscle, the stronger its color. */
const LEVEL_STYLE: Record<ActivationLevel, { label: string; edge: string; tag: string }> = {
  primary: { label: 'Primary', edge: 'border-accent bg-accent/10', tag: 'bg-accent text-accent-foreground' },
  secondary: { label: 'Secondary', edge: 'border-accent/40', tag: 'bg-accent/20 text-accent' },
  tertiary: { label: 'Stabilizer', edge: 'border-line-strong', tag: 'bg-surface-muted text-muted' },
};

const setsLabel = (n: number) => `${n} ${n === 1 ? 'set' : 'sets'}`;

/**
 * What a tapped muscle group got today: sets for each of its small muscles,
 * then the exercises that trained it.
 */
export function MuscleDetail({ group, logs }: { group: MuscleGroup; logs: SetLog[] }) {
  const { sections, exercises } = groupDetail(group, logs);

  return (
    <div className="space-y-3 text-xs">
      {sections.length > 1 && (
        <dl className="space-y-1">
          {sections.map(({ muscle, sets }) => (
            <div key={muscle} className="flex justify-between gap-2">
              <dt className={sets > 0 ? 'text-content' : 'text-muted'}>{MUSCLE_LABEL[muscle]}</dt>
              <dd className={`tabular-nums ${sets > 0 ? 'text-content' : 'text-muted'}`}>
                {sets > 0 ? setsLabel(sets) : 'not hit'}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {exercises.length === 0 ? (
        <p className="text-muted">No exercises for this yet today.</p>
      ) : (
        <ul className="space-y-1.5">
          {exercises.map(({ name, level, sets, credit, hits }, i) => (
            <li key={i} className={`border-l-4 rounded-r-md px-2 py-1.5 ${LEVEL_STYLE[level].edge}`}>
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-medium text-content leading-tight">{name}</span>
                <Tag level={level}>{LEVEL_STYLE[level].label}</Tag>
              </div>
              <div className="text-muted tabular-nums mt-0.5">
                {setsLabel(sets)}
                {credit !== sets && `, counts as ${credit}`}
              </div>
              {sections.length > 1 && (
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {hits.map((hit) => (
                    <Tag key={hit.muscle} level={hit.level}>
                      {MUSCLE_LABEL[hit.muscle]}
                    </Tag>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Tag({ level, children }: { level: ActivationLevel; children: string }) {
  return (
    <span
      className={`text-[10px] px-1.5 py-0.5 rounded-full whitespace-nowrap font-medium shrink-0 ${LEVEL_STYLE[level].tag}`}
    >
      {children}
    </span>
  );
}
