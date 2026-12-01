import { h, field, textInput, uid, announce, formatWhen } from './dom.js';
import { api, messageOf } from './api.js';
import { loadInto, emptyView, notice, loadingView } from './views.js';
import { clubRow, meetingCard, actionButton, stats } from './shared.js';

// "Host": the clubs I run.
export function hostScreen() {
  const slot = h('div', {});
  const content = h('div', { class: 'stack' },
    h('div', { class: 'page-title' },
      h('h1', { tabindex: '-1' }, 'Clubs I host'),
      h('p', { class: 'lede' }, 'Create a club, choose its book and schedule the discussions.')),
    h('div', {}, h('a', { class: 'button', href: '#/host/new' }, 'Start a new club')),
    slot);

  const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
  const load = async () => {
    const [clubs, calendar] = await Promise.all([api('GET', '/me/hosted-clubs'), api('GET', '/me/calendar')]);
    return { clubs, mine: calendar.filter((m) => m.role === 'host' && new Date(m.starts_at) > new Date()) };
  };
  loadInto(slot, load, ({ clubs, mine }) => {
    if (clubs.length === 0) return emptyView("You don't host a club yet", 'Start one and members can join it right away.');
    // The calendar is in date order, so the first meeting found for a club is its next one.
    const next = new Map();
    for (const meeting of mine) if (!next.has(meeting.club_id)) next.set(meeting.club_id, meeting);
    const noteFor = (club) => {
      const meeting = next.get(club.id);
      return h('p', { class: `shelf__next${meeting ? '' : ' muted'}` }, meeting ? `Next meeting: ${formatWhen(meeting.starts_at)}, ${meeting.topic}` : 'No meeting scheduled yet.');
    };
    return h('div', { class: 'stack' },
      stats([
        [clubs.length, clubs.length === 1 ? 'Club I host' : 'Clubs I host'],
        [clubs.reduce((sum, club) => sum + club.member_count, 0), 'Members in all'],
        [mine.length ? shortDate.format(new Date(mine[0].starts_at)) : '—', 'Next meeting'],
      ]),
      h('ul', { class: 'shelf' }, clubs.map((club) => clubRow(club, h('a', { class: 'button button--quiet', href: `#/host/${club.id}` }, 'Manage'), noteFor(club)))));
  });
  return { title: 'Clubs I host', content };
}

// Create a new club, or (with an id) edit one, delete it and run its meetings.
export async function hostFormScreen(ctx, id) {
  const club = id ? await api('GET', `/clubs/${id}`) : null;
  if (club && club.host_id !== ctx.user.id) {
    return {
      title: 'Not your club',
      content: h('div', { class: 'stack' }, h('h1', { tabindex: '-1' }, club.name), notice('Only the host can manage this club.', 'error'),
        h('a', { class: 'button button--quiet', href: `#/clubs/${club.id}` }, 'Back to the club')),
    };
  }

  const content = h('div', { class: 'stack' },
    h('div', { class: 'page-title' }, h('h1', { tabindex: '-1' }, club ? `Manage ${club.name}` : 'Start a new club')),
    clubForm(ctx, club));

  if (club) {
    content.append(deleteClub(ctx, club), h('h2', { class: 'section-title' }, 'Meetings'), meetingsSection(ctx, club));
  }
  return { title: club ? `Manage ${club.name}` : 'Start a new club', content };
}

function clubForm(ctx, club) {
  const maxCapacity = ctx.config.maxCapacity;
  const limits = ctx.config.limits ?? {}; // the page stops typing at the limits the server enforces
  const message = h('div', {});
  const name = field('Club name', textInput({ required: true, autocomplete: 'off', maxlength: limits.clubName, value: club?.name ?? '' }));
  const description = field('What is it about?', (fid) => h('textarea', { id: fid, rows: '3', maxlength: limits.clubDescription }, club?.description ?? ''), 'Optional. A sentence or two for people deciding whether to join.');
  const capacity = field('Member limit', (fid, hint) =>
    h('input', { type: 'number', id: fid, min: '1', max: String(maxCapacity), step: '1', required: true, inputmode: 'numeric', 'aria-describedby': hint, value: club?.capacity ?? '' }),
  `How many people can join, you not included. Up to ${maxCapacity}.`);
  const title = field('Current book', textInput({ autocomplete: 'off', maxlength: limits.bookTitle, value: club?.book_title ?? '' }), 'Title. Leave title and author empty for no book yet.');
  const author = field('Author', textInput({ autocomplete: 'off', maxlength: limits.bookAuthor, value: club?.book_author ?? '' }));
  const save = h('button', { class: 'button', type: 'submit' }, club ? 'Save changes' : 'Create club');

  return h('form', {
    class: 'form',
    novalidate: true,
    onsubmit: async (event) => {
      event.preventDefault();
      message.replaceChildren();
      const bookTitle = title.input.value.trim();
      const bookAuthor = author.input.value.trim();
      const limit = Number(capacity.input.value);
      if (!name.input.value.trim()) return message.replaceChildren(notice('Give the club a name.', 'error'));
      if (!Number.isInteger(limit) || limit < 1 || limit > maxCapacity) return message.replaceChildren(notice(`Enter a member limit from 1 to ${maxCapacity}.`, 'error'));
      if (Boolean(bookTitle) !== Boolean(bookAuthor)) return message.replaceChildren(notice('Enter both the book title and the author, or leave both empty.', 'error'));

      save.disabled = true;
      save.textContent = 'Saving…';
      try {
        let bookId = club?.current_book_id ?? null;
        if (!bookTitle) bookId = null;
        else if (bookTitle !== club?.book_title || bookAuthor !== club?.book_author) {
          bookId = (await api('POST', '/books', { title: bookTitle, author: bookAuthor })).id;
        }
        const body = { name: name.input.value, description: description.input.value, capacity: limit, currentBookId: bookId };
        if (club) {
          await api('PUT', `/clubs/${club.id}`, body);
          message.replaceChildren(notice('Changes saved.', 'success'));
          announce('Changes saved.');
          ctx.refresh();
        } else {
          const created = await api('POST', '/clubs', body);
          announce('Club created.');
          ctx.navigate(`#/host/${created.id}`);
        }
      } catch (error) {
        message.replaceChildren(notice(messageOf(error), 'error'));
      } finally {
        save.disabled = false;
        save.textContent = club ? 'Save changes' : 'Create club';
      }
    },
  }, name.node, description.node, capacity.node, title.node, author.node, message, save);
}

// Deleting asks first, in the page, so it works with a keyboard and cannot be done by one stray click.
function deleteClub(ctx, club) {
  const slot = h('div', {});
  const ask = () => slot.replaceChildren(
    h('div', { class: 'confirm' },
      h('p', {}, `Delete ${club.name} and all its meetings? This cannot be undone.`),
      actionButton({
        label: 'Yes, delete the club',
        busyLabel: 'Deleting…',
        kind: 'button--danger',
        run: () => api('DELETE', `/clubs/${club.id}`),
        onDone: () => { announce('Club deleted.'); ctx.navigate('#/host'); },
      }),
      h('button', { class: 'button button--quiet', type: 'button', onclick: () => slot.replaceChildren(trigger) }, 'Keep it')));
  const trigger = h('button', { class: 'button button--danger', type: 'button', onclick: ask }, 'Delete this club');
  slot.append(trigger);
  return slot;
}

function meetingsSection(ctx, club) {
  const listSlot = h('div', {});
  const heading = h('h3', {}, 'Schedule a meeting');
  const form = meetingForm(ctx, club, () => refresh(), (editing) => { heading.textContent = editing ? 'Edit this meeting' : 'Schedule a meeting'; });
  const refresh = () => loadInto(listSlot, () => api('GET', `/clubs/${club.id}/meetings`), (meetings) => {
    if (meetings.length === 0) return emptyView('No meetings yet', 'Schedule the first discussion below.');
    return h('ul', { class: 'meetings' }, meetings.map((m) => meetingCard(m, {
      extra: h('div', { class: 'row-actions' },
        h('button', { class: 'button button--quiet', type: 'button', onclick: () => form.edit(m) }, 'Edit this meeting'),
        actionButton({
          label: 'Delete this meeting',
          busyLabel: 'Deleting…',
          kind: 'button--quiet',
          run: () => api('DELETE', `/meetings/${m.id}`),
          onDone: () => { announce('Meeting deleted.'); form.reset(); refresh(); },
        })),
    })));
  });
  refresh();
  return h('div', { class: 'stack' }, listSlot, heading, form);
}

function meetingForm(ctx, club, onSaved, onMode = () => {}) {
  const limits = ctx.config.limits ?? {};
  const message = h('div', {});
  const suggestStatus = h('div', {});
  const when = field('Date and time', (fid) => h('input', { type: 'datetime-local', id: fid, required: true }));
  const place = field('Place or link', textInput({ required: true, autocomplete: 'off', maxlength: limits.meetingPlace }), 'A room, an address or a video link.');
  const topic = field('Topic', textInput({ required: true, autocomplete: 'off', maxlength: limits.meetingTopic }), 'For example: chapters 1 to 5.');
  const notes = field('Notes for question ideas', (fid, hint) => h('textarea', { id: fid, rows: '4', 'aria-describedby': hint }),
    'Optional. Paste a blurb or chapter notes. Only this text is sent to the model, and nothing is saved until you save the meeting. Do not paste personal or private information, because the model provider may use it to improve its products.');
  const questions = [1, 2, 3].map((n) => field(`Question ${n}`, textInput({ autocomplete: 'off', maxlength: limits.question })));
  const boxes = ctx.config.tags.map((tag) => {
    const fid = uid('tag');
    const input = h('input', { type: 'checkbox', id: fid, value: tag });
    return { input, node: h('label', { class: 'check', for: fid }, input, tag) };
  });

  const suggestButton = h('button', { class: 'button button--quiet', type: 'button', onclick: suggest }, 'Suggest questions');
  const save = h('button', { class: 'button', type: 'submit' }, 'Save meeting');
  const cancel = h('button', { class: 'button button--quiet', type: 'button', hidden: true, onclick: () => reset() }, 'Cancel');
  let editingId = null;

  // datetime-local wants the person's own clock time, not UTC
  const localValue = (iso) => {
    const d = new Date(iso);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };
  function reset() {
    editingId = null;
    [when, place, topic, notes, ...questions].forEach((f) => { f.input.value = ''; });
    boxes.forEach((b) => { b.input.checked = false; });
    suggestStatus.replaceChildren();
    message.replaceChildren();
    save.textContent = 'Save meeting';
    cancel.hidden = true;
    onMode(false);
  }
  function edit(meeting) {
    reset();
    editingId = meeting.id;
    when.input.value = localValue(meeting.starts_at);
    place.input.value = meeting.place_or_link;
    topic.input.value = meeting.topic;
    questions.forEach((q, i) => { q.input.value = meeting.questions[i] ?? ''; });
    boxes.forEach((b) => { b.input.checked = meeting.tags.includes(b.input.value); });
    save.textContent = 'Save changes';
    cancel.hidden = false;
    onMode(true);
    form.scrollIntoView({ block: 'start' });
    when.input.focus();
    announce('Editing this meeting. Change what you need, then save.');
  }

  async function suggest() {
    suggestStatus.replaceChildren();
    if (!notes.input.value.trim()) {
      suggestStatus.replaceChildren(notice('Paste some notes first, then ask for suggestions.', 'error'));
      return;
    }
    suggestButton.disabled = true;
    suggestButton.setAttribute('aria-busy', 'true');
    suggestStatus.replaceChildren(loadingView('Asking the model for questions. This can take a few seconds.'));
    try {
      const draft = await api('POST', `/clubs/${club.id}/meeting-suggestions`, { notes: notes.input.value });
      if (draft.source === 'model') {
        draft.questions.forEach((q, i) => { questions[i].input.value = q; });
        boxes.forEach((b) => { b.input.checked = draft.tags.includes(b.input.value); });
        suggestStatus.replaceChildren(notice('These questions are suggestions from a model, not facts about the book. Read them, change anything, then save the meeting.', 'suggestion'));
        announce('Suggested questions added to the form.');
      } else {
        suggestStatus.replaceChildren(notice(draft.message, 'error'));
      }
    } catch (error) {
      suggestStatus.replaceChildren(notice(`${messageOf(error)} You can still write the questions yourself.`, 'error'));
    } finally {
      suggestButton.disabled = false;
      suggestButton.removeAttribute('aria-busy');
    }
  }

  const form = h('form', {
    class: 'form',
    novalidate: true,
    onsubmit: async (event) => {
      event.preventDefault();
      message.replaceChildren();
      const picked = boxes.filter((b) => b.input.checked).map((b) => b.input.value);
      if (!when.input.value || !place.input.value.trim() || !topic.input.value.trim()) {
        return message.replaceChildren(notice('Fill in the date and time, the place and the topic.', 'error'));
      }
      if (picked.length > 2) return message.replaceChildren(notice('Choose at most two tags.', 'error'));

      const wasEditing = editingId !== null;
      save.disabled = true;
      save.textContent = 'Saving…';
      try {
        const body = {
          startsAt: new Date(when.input.value).toISOString(),
          placeOrLink: place.input.value,
          topic: topic.input.value,
          questions: questions.map((q) => q.input.value).filter((q) => q.trim()),
          tags: picked,
        };
        if (wasEditing) await api('PUT', `/meetings/${editingId}`, body);
        else await api('POST', `/clubs/${club.id}/meetings`, body);
        reset();
        const done = wasEditing ? 'Meeting saved.' : 'Meeting scheduled.';
        message.replaceChildren(notice(done, 'success'));
        announce(done);
        onSaved();
      } catch (error) {
        message.replaceChildren(notice(messageOf(error), 'error'));
      } finally {
        save.disabled = false;
        save.textContent = editingId !== null ? 'Save changes' : 'Save meeting';
      }
    },
  }, when.node, place.node, topic.node, notes.node, h('div', { class: 'stack-tight' }, suggestButton, suggestStatus),
  ...questions.map((q) => q.node),
  h('fieldset', {}, h('legend', {}, 'Theme tags (up to 2)'), h('div', { class: 'checks' }, boxes.map((b) => b.node))),
  message, h('div', { class: 'row-actions' }, save, cancel));
  form.edit = edit;
  form.reset = reset;
  return form;
}
