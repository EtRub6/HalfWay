import type { LocatedPerson, PlaceKind } from '../types';
import { personColor, personInitial } from '../lib/colors';
import Shield from './Shield';

type Props = {
  people: LocatedPerson[];
  kinds: PlaceKind[];
  openNow: boolean;
  onEdit: () => void;
};

const KIND_WORD: Record<PlaceKind, string> = {
  restaurant: 'restaurants', cafe: 'cafés', fast_food: 'fast food', bar: 'bars',
};

/** After a search, the form folds down into this one-glance summary of the trip. */
export default function TripSummary({ people, kinds, openNow, onEdit }: Props) {
  return (
    <section className="trip-summary" aria-label="Your trip">
      <ul>
        {people.map((p, i) => (
          <li key={p.id}>
            <Shield color={personColor(i)} label={personInitial(p.name, i)} size={22} />
            <span className="ts-name">{p.name || `Person ${i + 1}`}</span>
            <span className="ts-from">{p.address}</span>
          </li>
        ))}
      </ul>
      <p className="ts-kinds">Looking at {kinds.map(k => KIND_WORD[k]).join(', ')}{openNow ? ', open now' : ''}</p>
      <button type="button" className="text-button" onClick={onEdit}>Edit trip</button>
    </section>
  );
}
