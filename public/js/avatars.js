// Avatars: a small picture on a coloured circle, or the person's initials until they pick one.
// The picture keys and colour keys are the ones the server accepts (src/constants.js); the drawings
// live here. Every picture is a few strokes in `currentColor`, so it follows whatever colour the
// stylesheet gives it and is visible on every background the design uses.

import { h } from './dom.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// key: [name a person hears, the drawing as an SVG path on a 24 by 24 grid]
export const ICONS = {
  'open-book': ['Open book', 'M3 6c3-1.5 6-1.5 9 0c3-1.5 6-1.5 9 0v13c-3-1.5-6-1.5-9 0c-3-1.5-6-1.5-9 0z M12 6v13'],
  'book-stack': ['Stack of books', 'M4 4h16v4H4z M6 9h13v4H6z M4 14h16v4H4z'],
  'closed-book': ['Closed book', 'M7 3h11v18H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M7 17h11 M10 7h5'],
  bookmark: ['Bookmark', 'M7 3h10v18l-5-4-5 4z'],
  bookmarks: ['Bookmarks', 'M4 6h9v14l-4.5-3.5L4 20z M16 4h4v13'],
  quill: ['Quill', 'M20 4C11 4 6 9 6 16l-2 4 4-2c7 0 12-5 12-14z M8 16l8-8'],
  pencil: ['Pencil', 'M4 20l1-5L16 4l4 4L9 19z M14 6l4 4'],
  'pen-nib': ['Pen nib', 'M12 3l5 9-5 8-5-8z M12 3v8 M10.5 12a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0'],
  notebook: ['Notebook', 'M6 3h12v18H6z M9 3v18 M12 8h3 M12 12h3'],
  glasses: ['Reading glasses', 'M3 14a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M13 14a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M11 14h2 M3 14l2-7 M21 14l-2-7'],
  quotation: ['Quotation', 'M5 11h5v6H5z M7 17c0 2-1 3-2 4 M14 11h5v6h-5z M16 17c0 2-1 3-2 4'],
  library: ['Library', 'M3 9l9-5 9 5z M5 9v9 M9 9v9 M15 9v9 M19 9v9 M3 20h18'],
  teacup: ['Teacup', 'M4 9h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z M16 10h2a2 2 0 0 1 0 5h-2 M8 4v2 M12 4v2'],
  candle: ['Candle', 'M9 11h6v10H9z M12 3c2 2 2 4 0 5c-2-1-2-3 0-5z M12 8v3'],
  lamp: ['Reading lamp', 'M9 18h6 M10 21h4 M12 3a6 6 0 0 0-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 0 0-4-10z'],
  key: ['Old key', 'M12 12a4 4 0 1 0-6 5a4 4 0 0 0 6-5z M11.5 12.5L20 4 M17 7l3 3 M14 10l2 2'],
};

// key: name a person hears. The colours themselves are in tokens.css (the book spine colours).
export const COLORS = { crimson: 'Crimson', forest: 'Forest', navy: 'Navy', plum: 'Plum', brass: 'Brass', slate: 'Slate' };

export function iconSvg(key) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  const attributes = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' };
  for (const [name, value] of Object.entries(attributes)) svg.setAttribute(name, value);
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', ICONS[key][1]);
  svg.append(path);
  return svg;
}

// "Alice Archer" is AA, "Alice" is A, and a blank name is a question mark.
export function initialsOf(name) {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean).map((word) => Array.from(word)[0].toUpperCase());
  if (words.length === 0) return '?';
  return words.length === 1 ? words[0] : words[0] + words[words.length - 1];
}

// person: { name, avatar: { icon, color } | null }. The circle is decoration: the name is always written next to it.
export function avatarEl({ name, avatar }, size = 'sm') {
  const picked = avatar && ICONS[avatar.icon] && COLORS[avatar.color];
  return h('span', { class: `avatar avatar--${size} ${picked ? `tint--${avatar.color}` : 'avatar--plain'}`, 'aria-hidden': 'true' },
    picked ? iconSvg(avatar.icon) : initialsOf(name));
}

// A club carries its host's avatar as two plain columns.
export const hostAvatar = (club) =>
  avatarEl({ name: club.host_name, avatar: club.host_avatar_icon && club.host_avatar_color ? { icon: club.host_avatar_icon, color: club.host_avatar_color } : null });
