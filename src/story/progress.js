// Which chapters a player has finished, kept by title so that chapters added later never count as played.
const OLD = {
  story: ['First Tab', 'Nothing Left', 'Hotbox', 'The Man in Your Coat', 'House Calls', 'Blue', 'Double Time', 'Low Tide', 'White Lines', 'Scarecrow Season', 'Bottled', 'The Surveyor', 'The Choir', 'Eight Tickets', 'The Lamplighter', 'The Conductor', 'Moth Season', 'The Long Way Down', 'Count the Doors', 'Repossession', 'Last Song', 'Whoever Blinks', 'The Broker', 'Come Down'],
  dealer: ['Marsh Flowers', 'Three Names', 'A Fifth', 'Porchlights', 'The Hearse', 'The 14', 'Hush', 'Somebody Who Can’t Sleep', 'Broken Glass', 'Nine Lanterns', 'He’s Sent a Car', 'By Weight', 'Under the Sheet', 'The Last Corner', 'The Glasshouse', 'Monday'],
};
/** Saves from before 2.1 only knew the highest chapter reached: work out the titles, and find the same place in today's list. */
export function progress(s, slot, book) {
  if (s.done && typeof s.done === 'object') return s; const was = OLD[slot], over = s.ch >= was.length || !!s.flags?.done, i = book.findIndex((C) => C.title === was[s.ch]);
  const flags = Object.fromEntries(Object.entries(s.flags || {}).filter(([k]) => !/^n\d/.test(k))); // running counts belong to chapter numbers that have moved
  return { ...s, flags, ch: over ? book.length : Math.max(0, i), done: Object.fromEntries(was.slice(0, over ? was.length : Math.max(s.top || 0, s.ch)).map((t) => [t, true])) };
}
/** A chapter is open once it, or the one before it, is finished; or when the dev menu says so. */
export const opened = (book, i, save, all) => !!(all || i === 0 || save?.done?.[book[i].title] || save?.done?.[book[i - 1].title] || (save && save.ch === i));
