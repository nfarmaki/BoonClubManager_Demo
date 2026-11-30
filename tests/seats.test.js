const test = require('node:test');
const assert = require('node:assert/strict');

// public/js/seats.js is an ES module with no imports, so it loads from CommonJS tests through import().
const load = () => import('../public/js/seats.js');

test('AC-82 one member in a big club still fills one seat', async () => {
  const { takenSeats } = await load();
  assert.equal(takenSeats({ capacity: 25, member_count: 1 }), 1);
  assert.equal(takenSeats({ capacity: 50, member_count: 1 }), 1);
});

test('AC-82 an empty club fills no seat and a full club fills every seat', async () => {
  const { takenSeats } = await load();
  assert.equal(takenSeats({ capacity: 25, member_count: 0 }), 0);
  assert.equal(takenSeats({ capacity: 25, member_count: 25 }), 12);
  assert.equal(takenSeats({ capacity: 5, member_count: 5 }), 5);
});

test('AC-82 a club with a free place never draws every seat as taken', async () => {
  const { takenSeats } = await load();
  assert.equal(takenSeats({ capacity: 25, member_count: 24 }), 11);
  assert.equal(takenSeats({ capacity: 3, member_count: 2 }), 2);
});

test('AC-82 small clubs keep one seat per place', async () => {
  const { takenSeats, shownSeats } = await load();
  assert.equal(shownSeats({ capacity: 5 }), 5);
  assert.equal(shownSeats({ capacity: 40 }), 12);
  assert.equal(takenSeats({ capacity: 15, member_count: 1 }), 1);
});
