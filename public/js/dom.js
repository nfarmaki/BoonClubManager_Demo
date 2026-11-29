// A tiny way to build page elements. Text is always added as text, never as HTML, so nothing a
// user typed (a club name, a book title) can ever become markup.

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs ?? {})) {
    if (value === false || value === null || value === undefined) continue;
    if (name === 'class') el.className = value;
    else if (name.startsWith('on')) el.addEventListener(name.slice(2).toLowerCase(), value);
    else el.setAttribute(name, value === true ? '' : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(typeof child === 'object' ? child : document.createTextNode(String(child)));
  }
  return el;
}

let nextId = 0;
export const uid = (prefix) => `${prefix}-${(nextId += 1)}`;

// A labelled form field. The label is tied to the input, so a screen reader reads it.
export function field(label, makeInput, hint) {
  const id = uid('f');
  const hintId = hint ? `${id}-hint` : null;
  const input = makeInput(id, hintId);
  return {
    input,
    node: h('div', { class: 'field' }, h('label', { for: id }, label), hint ? h('span', { class: 'hint', id: hintId }, hint) : null, input),
  };
}

export const textInput = (attrs = {}) => (id, hintId) => h('input', { type: 'text', id, 'aria-describedby': hintId, ...attrs });

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'short' });
export const formatWhen = (iso) => dateFormat.format(new Date(iso));

export function announce(text) {
  const el = document.getElementById('announcer');
  if (el) el.textContent = text;
}
