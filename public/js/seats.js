// How many round seats to draw for a club. Pure arithmetic, so it can be tested without a browser.

const MAX_SEATS = 12;

export const shownSeats = (club) => Math.min(club.capacity, MAX_SEATS);

// Filled seats are scaled when a club is bigger than twelve places, but rounding must not hide the truth:
// one member always fills a seat, and a club with a free place never looks full.
export function takenSeats(club) {
  const shown = shownSeats(club);
  const members = Math.min(club.member_count, club.capacity);
  if (members <= 0) return 0;
  const scaled = Math.round((members / club.capacity) * shown);
  const atLeastOne = Math.max(scaled, 1);
  return members < club.capacity ? Math.min(atLeastOne, shown - 1 || 1) : shown;
}
