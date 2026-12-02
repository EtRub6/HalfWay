import { useEffect, useMemo, useState } from 'react';
import type { LocatedPerson, Person, PlaceKind, RankedPlace } from './types';
import PeopleForm, { EXAMPLE_PEOPLE, newPerson } from './components/PeopleForm';
import StatusSteps from './components/StatusSteps';
import MapView from './components/MapView';
import TripSummary from './components/TripSummary';
import SelectedPlace from './components/SelectedPlace';
import PlaceList from './components/PlaceList';
import { useMeetup } from './hooks/useMeetup';
import { useTheme } from './hooks/useTheme';
import { useHiddenPlaces } from './hooks/useHiddenPlaces';

// Shared empty lists, so the map doesn't think the data changed on every re-render.
const NO_PEOPLE: LocatedPerson[] = [];
const NO_PLACES: RankedPlace[] = [];

export default function App() {
  const [people, setPeople] = useState<Person[]>(EXAMPLE_PEOPLE);
  const [kinds, setKinds] = useState<PlaceKind[]>(['restaurant', 'cafe']);
  const [openNow, setOpenNow] = useState(true);
  const [formOpen, setFormOpen] = useState(true);
  const [selectedId, setSelectedId] = useState('');
  const { status, result, error, search } = useMeetup();
  const [theme, toggleTheme] = useTheme();
  const { hidden, hide, showAll } = useHiddenPlaces();

  const busy = status === 'locating' || status === 'searching' || status === 'routing';
  const done = status === 'done' && result !== null;

  // The options shown: the 10 fairest that the user hasn't hidden as closed.
  const visible = useMemo(
    () => (result ? result.ranked.filter(r => !hidden.has(r.place.id)).slice(0, 10) : NO_PLACES),
    [result, hidden]
  );
  const hiddenCount = result ? result.ranked.filter(r => hidden.has(r.place.id)).length : 0;

  // A new result: fold the form away and select the fairest place.
  useEffect(() => {
    if (result) {
      setSelectedId('');
      setFormOpen(false);
    }
  }, [result]);

  // If nothing (or a hidden place) is selected, fall back to the fairest visible one.
  const found = visible.findIndex(r => r.place.id === selectedId);
  const selectedIndex = found >= 0 ? found : 0;
  const current = visible[selectedIndex];

  function hideCurrent() {
    hide(current.place.id);
    setSelectedId(''); // move on to the next-fairest place
  }

  return (
    <div className="shell">
      <MapView
        theme={theme}
        people={done ? result.people : NO_PEOPLE}
        ranked={done ? visible : NO_PLACES}
        selectedId={done && current ? current.place.id : undefined}
        onSelect={setSelectedId}
      />

      <aside className="panel">
        <header className="panel-head">
          <a href="./" className="wordmark" aria-label="HalfWay home">HalfWay</a>
          <button type="button" className="theme-toggle" onClick={toggleTheme} aria-pressed={theme === 'dark'}>
            {theme === 'dark' ? 'Day mode' : 'Night mode'}
          </button>
        </header>

        {(formOpen || !done) && (
          <>
            <h1>Meet where the drive is fair.</h1>
            <p className="lede">
              The middle of the map isn't the middle of the drive. HalfWay times the real trip from
              everyone's door and picks the spot where nobody's stuck with the long haul.
            </p>
            <PeopleForm
              people={people}
              kinds={kinds}
              openNow={openNow}
              busy={busy}
              onPeopleChange={setPeople}
              onKindsChange={setKinds}
              onOpenNowChange={setOpenNow}
              onSubmit={() => search({ people, kinds, openNow })}
              onDemo={() => search({ people, kinds, demo: true })}
            />
            {status === 'idle' && (
              <p className="hint">
                Filled in with three friends in Edison, Piscataway, and New Brunswick.{' '}
                <button type="button" className="text-button" onClick={() => setPeople([newPerson(), newPerson()])}>
                  Start blank
                </button>
              </p>
            )}
          </>
        )}

        {busy && <StatusSteps status={status} />}

        {status === 'error' && error && (
          <div className="notice" role="alert">
            <p>{error}</p>
            <button type="button" className="text-button" onClick={() => search({ people, kinds, demo: true })}>
              Load the saved example instead
            </button>
          </div>
        )}

        {done && (
          <>
            {!formOpen && <TripSummary people={result.people} kinds={kinds} openNow={openNow} onEdit={() => setFormOpen(true)} />}
            {current ? (
              <>
                <SelectedPlace ranked={current} rank={selectedIndex + 1} people={result.people} onHide={hideCurrent} />
                <h3 className="list-title">Top {visible.length} options, fairest first</h3>
                <PlaceList ranked={visible} people={result.people} selectedId={current.place.id} onSelect={setSelectedId} />
              </>
            ) : (
              <p className="notice">You've hidden every option from this search.</p>
            )}
            {hiddenCount > 0 && (
              <p className="hidden-note">
                {hiddenCount === 1 ? '1 place' : `${hiddenCount} places`} hidden as closed.{' '}
                <button type="button" className="text-button" onClick={showAll}>Show them again</button>
              </p>
            )}
            <details className="matched">
              <summary>Check the addresses we used</summary>
              <ul>
                {result.people.map((p, i) => (
                  <li key={p.id}><strong>{p.name || `Person ${i + 1}`}:</strong> {p.matchedAddress}</li>
                ))}
              </ul>
            </details>
          </>
        )}

        <footer className="panel-foot">
          <p>
            Addresses by Photon and Nominatim, places by the Overpass API, drive times by OSRM,
            map data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>.
          </p>
          <p>Made by Ethan, Dennis, Aprant, and Kevin at Rutgers Blueprint, fall 2026.</p>
        </footer>
      </aside>
    </div>
  );
}
