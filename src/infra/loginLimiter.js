'use strict';

const MINUTE = 60 * 1000;

// Slows down password guessing. It counts failed sign-ins in a sliding window, per account from one
// address (5 failures) and per address across all accounts (20 failures). Counting per account and
// address together means a stranger cannot lock the real owner out from somewhere else.
// The counts live in memory, which is right for one server; with several servers they would need
// to move into the database.
function createLoginLimiter({ now = () => new Date(), maxPerAccount = 5, maxPerAddress = 20, windowMs = 15 * MINUTE } = {}) {
  const failures = new Map(); // key -> times of recent failures

  const recent = (key) => {
    const t = now().getTime();
    const list = (failures.get(key) ?? []).filter((time) => t - time < windowMs);
    if (list.length) failures.set(key, list);
    else failures.delete(key);
    return list;
  };

  const accountKey = (address, email) => `account|${address}|${email}`;
  const addressKey = (address) => `address|${address}`;

  const waitFor = (key, max) => {
    const list = recent(key);
    return list.length >= max ? list[0] + windowMs - now().getTime() : 0;
  };

  const add = (key) => {
    recent(key);
    failures.set(key, [...(failures.get(key) ?? []), now().getTime()]);
  };

  return {
    // Milliseconds until this attempt is allowed; 0 means go ahead.
    retryAfterMs: (address, email) => Math.max(waitFor(accountKey(address, email), maxPerAccount), waitFor(addressKey(address), maxPerAddress)),
    recordFailure(address, email) {
      add(accountKey(address, email));
      add(addressKey(address));
    },
    // A good sign-in clears the account's count (the address's count keeps running).
    clear: (address, email) => failures.delete(accountKey(address, email)),
    size: () => {
      for (const key of [...failures.keys()]) recent(key); // drop what has expired
      return failures.size;
    },
  };
}

module.exports = { createLoginLimiter };
