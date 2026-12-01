import type { MeetupStatus } from '../types';

const STEPS: { status: MeetupStatus; label: string }[] = [
  { status: 'locating', label: 'Finding where everyone is' },
  { status: 'searching', label: 'Looking for places in the middle' },
  { status: 'routing', label: 'Timing every drive' },
];

/** Loading state: the three API steps drawn as stops along a route. */
export default function StatusSteps({ status }: { status: MeetupStatus }) {
  const current = STEPS.findIndex(s => s.status === status);

  return (
    <ol className="route-steps" role="status" aria-live="polite">
      {STEPS.map((step, i) => {
        const state = i < current ? 'done' : i === current ? 'active' : 'todo';
        return (
          <li key={step.status} className={`route-step ${state}`}>
            <span className="route-stop" aria-hidden="true" />
            <span>{step.label}{state === 'active' ? '…' : ''}</span>
            <span className="visually-hidden">{state === 'done' ? ' (done)' : state === 'active' ? ' (in progress)' : ''}</span>
          </li>
        );
      })}
    </ol>
  );
}
