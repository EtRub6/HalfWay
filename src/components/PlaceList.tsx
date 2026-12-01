import type { LocatedPerson, RankedPlace } from '../types';
import { personColor, personInitial } from '../lib/colors';
import Shield from './Shield';
import { hoursClass, openStatus, statusLabel } from '../lib/openingHours';

type Props = {
  ranked: RankedPlace[];
  people: LocatedPerson[];
  selectedId: string;
  onSelect: (id: string) => void;
};

const minutes = (s: number) => Math.max(1, Math.round(s / 60));

/** Every option, fairest first. Each row shows everyone's drive and the longest one. */
export default function PlaceList({ ranked, people, selectedId, onSelect }: Props) {
  return (
    <ol className="place-list">
      {ranked.map((r, i) => (
        <li key={r.place.id}>
          <button type="button" className={r.place.id === selectedId ? 'place-row selected-row' : 'place-row'}
            aria-pressed={r.place.id === selectedId} onClick={() => onSelect(r.place.id)}>
            <span className="pr-rank">{i + 1}</span>
            <span className="pr-main">
              <span className="pr-name">{r.place.name}</span>
              <span className={`pr-hours hours ${hoursClass(r.place.openingHours)}`}>
                {statusLabel(openStatus(r.place.openingHours))}
              </span>
              <span className="pr-times">
                {people.map((person, p) => (
                  <span key={person.id} className="pr-time">
                    <Shield color={personColor(p)} label={personInitial(person.name, p)} size={15} />
                    {minutes(r.times[p])}
                  </span>
                ))}
              </span>
            </span>
            <span className="pr-max"><strong>{minutes(r.maxTime)}</strong> min</span>
          </button>
        </li>
      ))}
    </ol>
  );
}
