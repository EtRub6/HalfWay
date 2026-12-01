import { useEffect, useState } from 'react';
import type { LocatedPerson, PostalAddress, RankedPlace } from '../types';
import { formatDuration } from '../lib/fairness';
import { personColor, personInitial } from '../lib/colors';
import { formatAddress, googleMapsUrl, placeKind } from '../lib/places';
import { addressAt } from '../api/geocode';
import { hoursClass, openStatus, statusLabel } from '../lib/openingHours';
import Shield from './Shield';

type Props = {
  ranked: RankedPlace;
  rank: number;
  people: LocatedPerson[];
  /** Hide this place (the user knows it has closed). */
  onHide: () => void;
};

/** The place currently selected (the fairest one by default), with everyone's drive time. */
export default function SelectedPlace({ ranked, rank, people, onHide }: Props) {
  const { place, times, maxTime, spread } = ranked;

  // Look up the full postal address for this place, so we can show it and so the
  // Google Maps link opens the business itself.
  const [found, setFound] = useState<PostalAddress | null>(null);
  useEffect(() => {
    setFound(null);
    const controller = new AbortController();
    addressAt(place, controller.signal).then(setFound).catch(() => { /* keep what we have */ });
    return () => controller.abort();
  }, [place]);
  const address = formatAddress(place, found);

  return (
    <article className="selected" aria-live="polite">
      <p className="selected-tag">{rank === 1 ? 'Fairest stop' : `Option ${rank}`}</p>
      <h2>{place.name}</h2>
      <p className={`hours ${hoursClass(place.openingHours)}`}>{statusLabel(openStatus(place.openingHours))}</p>
      <p className="selected-sub">
        {placeKind(place)}
        {address && <><br />{address}</>}
      </p>

      <ul className="selected-times">
        {people.map((person, i) => (
          <li key={person.id}>
            <Shield color={personColor(i)} label={personInitial(person.name, i)} size={22} />
            <span className="st-name">{person.name || `Person ${i + 1}`}</span>
            <span className={times[i] === maxTime ? 'st-min longest' : 'st-min'}>{formatDuration(times[i])}</span>
          </li>
        ))}
      </ul>

      <p className="selected-note">
        Longest drive {formatDuration(maxTime)}. Everyone arrives within {formatDuration(spread)} of each other.
      </p>
      <a className="button secondary" href={googleMapsUrl(place, found)} target="_blank" rel="noopener noreferrer">
        Open in Google Maps
      </a>
      <p className="closed-report">
        Closed for good?{' '}
        <button type="button" className="text-button" onClick={onHide}>Hide this place</button>
        <span className="closed-why">Our map data comes from OpenStreetMap volunteers and can be behind.</span>
      </p>
    </article>
  );
}
