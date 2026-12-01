import { useState } from 'react';
import type React from 'react';
import type { AddressSuggestion, Person, PlaceKind } from '../types';
import { personColor, personInitial } from '../lib/colors';
import Shield from './Shield';
import AddressInput from './AddressInput';

type Props = {
  people: Person[];
  kinds: PlaceKind[];
  openNow: boolean;
  onOpenNowChange: (value: boolean) => void;
  busy: boolean;
  onPeopleChange: (people: Person[]) => void;
  onKindsChange: (kinds: PlaceKind[]) => void;
  onSubmit: () => void;
  onDemo: () => void;
};

const KIND_OPTIONS: { value: PlaceKind; label: string }[] = [
  { value: 'restaurant', label: 'Restaurants' },
  { value: 'cafe', label: 'Cafés' },
  { value: 'fast_food', label: 'Fast food' },
  { value: 'bar', label: 'Bars' },
];

const MAX_PEOPLE = 5;
let nextId = 100;
export const newPerson = (name = '', address = ''): Person => ({ id: String(nextId++), name, address });

export const EXAMPLE_PEOPLE: Person[] = [
  newPerson('Maya', 'Edison, NJ'),
  newPerson('Jordan', 'Piscataway, NJ'),
  newPerson('Sam', 'New Brunswick, NJ'),
];

export default function PeopleForm({
  people, kinds, openNow, busy, onPeopleChange, onKindsChange, onOpenNowChange, onSubmit, onDemo,
}: Props) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [kindError, setKindError] = useState('');

  function update(id: string, field: 'name' | 'address', value: string) {
    onPeopleChange(people.map(p => {
      if (p.id !== id) return p;
      // Typing over a picked address means it's no longer that exact spot.
      return field === 'address' ? { ...p, address: value, pinned: undefined } : { ...p, name: value };
    }));
    if (field === 'address' && errors[id]) {
      setErrors(current => ({ ...current, [id]: '' }));
    }
  }

  function pickAddress(id: string, s: AddressSuggestion) {
    const address = [s.title, s.detail].filter(Boolean).join(', ');
    onPeopleChange(people.map(p => (p.id === id ? { ...p, address, pinned: s } : p)));
    setErrors(current => ({ ...current, [id]: '' }));
  }

  function remove(id: string) {
    onPeopleChange(people.filter(p => p.id !== id));
  }

  function toggleKind(kind: PlaceKind) {
    setKindError('');
    onKindsChange(kinds.includes(kind) ? kinds.filter(k => k !== kind) : [...kinds, kind]);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const found: Record<string, string> = {};
    people.forEach((p, i) => {
      if (!p.address.trim()) found[p.id] = `Address for ${p.name.trim() || `person ${i + 1}`} is required!`;
    });
    setErrors(found);
    const noKinds = kinds.length === 0;
    setKindError(noKinds ? 'Pick at least one kind of place.' : '');

    const firstBad = people.find(p => found[p.id]);
    if (firstBad) {
      document.getElementById(`address-${firstBad.id}`)?.focus();
      return;
    }
    if (noKinds) return;
    onSubmit();
  }

  return (
    <form className="trip-form" onSubmit={handleSubmit} noValidate aria-busy={busy}>
      <fieldset className="fs-people">
        <legend>Who's coming</legend>
        <ol className="people">
          {people.map((person, i) => (
            <li key={person.id} className="person-row">
              <span className="person-shield"><Shield color={personColor(i)} label={personInitial(person.name, i)} /></span>
              <div className="field name-field">
                <label htmlFor={`name-${person.id}`}>Name</label>
                <input id={`name-${person.id}`} value={person.name} placeholder={`Person ${i + 1}`}
                  onChange={e => update(person.id, 'name', e.target.value)} />
              </div>
              <div className="field address-field">
                <label htmlFor={`address-${person.id}`}>Starting from</label>
                <AddressInput id={`address-${person.id}`} value={person.address}
                  pinned={!!person.pinned}
                  invalid={!!errors[person.id]}
                  describedBy={errors[person.id] ? `err-${person.id}` : undefined}
                  onType={text => update(person.id, 'address', text)}
                  onPick={s => pickAddress(person.id, s)} />
                {errors[person.id] && <p className="field-error" id={`err-${person.id}`}>{errors[person.id]}</p>}
              </div>
              {people.length > 2 && (
                <button type="button" className="icon-button" onClick={() => remove(person.id)}
                  aria-label={`Remove ${person.name || `person ${i + 1}`}`}>×</button>
              )}
            </li>
          ))}
        </ol>
        {people.length < MAX_PEOPLE && (
          <button type="button" className="add-person" onClick={() => onPeopleChange([...people, newPerson()])}>
            Add someone
          </button>
        )}
      </fieldset>

      <fieldset className="fs-kinds">
        <legend>Kind of place</legend>
        <div className="chips">
          {KIND_OPTIONS.map(option => (
            <button key={option.value} type="button"
              className={kinds.includes(option.value) ? 'chip active' : 'chip'}
              aria-pressed={kinds.includes(option.value)}
              onClick={() => toggleKind(option.value)}>
              {option.label}
            </button>
          ))}
        </div>
        {kindError && <p className="field-error">{kindError}</p>}
        <label className="switch">
          <input type="checkbox" checked={openNow} onChange={e => onOpenNowChange(e.target.checked)} />
          <span className="switch-track" aria-hidden="true" />
          Open now only
        </label>
      </fieldset>

      <div className="form-actions">
        <button type="submit" className="button primary" disabled={busy}>
          {busy ? 'Working it out…' : 'Find the fair spot'}
        </button>
        <button type="button" className="text-button" onClick={onDemo} disabled={busy}>
          Load a saved example
        </button>
      </div>
    </form>
  );
}
