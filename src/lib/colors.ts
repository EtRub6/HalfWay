// One color per person, taken from road-atlas route colors. Used for their shield,
// their route line on the map, and their bars in the mileage chart.
const PALETTE = ['#22509E', '#C2362B', '#7A4FA3', '#1B8073', '#B4661A'];

export function personColor(index: number): string {
  return PALETTE[index % PALETTE.length];
}

/** The letter shown on someone's shield: first letter of their name, or their number. */
export function personInitial(name: string, index: number): string {
  return (name.trim()[0] ?? String(index + 1)).toUpperCase();
}
