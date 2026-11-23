(() => {
'use strict';

const FIELDS = [
  ['casco', 'CASCO'], ['rca', 'RCA'], ['itp', 'ITP'],
  ['rovinieta', 'Rovinietă'], ['tyres', 'Anvelope'], ['fuel', 'Carburant'],
];
const dueLabels = { tyres: 'Next tyre change / check' };
const fleetDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit',
});
const dateLabel = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric',
});

function today() {
  const parts = Object.fromEntries(fleetDate.formatToParts(new Date()).map(p => [p.type, p.value]));
  return [parts.year, parts.month, parts.day].join('-');
}

window.createFleetCare = ({ api, S, $, esc, label, matchCar, daysBetween, openModal, closeModal, modalHead, toast, friendlyError }) => {
  let rows = new Map(), session = 0, request = 0;
  let search = '';
  const key = (carId, kind) => JSON.stringify([carId, kind]);
  const valueOf = (carId, kind) => {
    const row = rows.get(key(carId, kind));
    return (kind === 'fuel' ? row?.fuel_pct : row?.due_on) ?? null;
  };
  function status(kind, value, date) {
    if (value === null) return { tone: '', text: 'Missing', rank: 3 };
    if (kind === 'fuel') return value <= 25
      ? { tone: 'amber', text: `${value}% · Low`, rank: 2 }
      : { tone: 'green', text: `${value}%`, rank: 4 };
    const remaining = daysBetween(date, value);
    const text = dateLabel.format(new Date(value + 'T00:00:00Z'));
    if (remaining < 0) return { tone: 'red', text: text + ' · Overdue', rank: 0 };
    if (remaining <= 7) return { tone: 'amber', text: text + (remaining ? ' · ' + remaining + 'd left' : ' · Due today'), rank: 1 };
    if (remaining <= 30) return { tone: 'amber', text: text + ' · ' + remaining + 'd left', rank: 2 };
    return { tone: 'green', text, rank: 4 };
  }

  function updateButton(car, text = 'Update status') {
    return `<button type="button" class="btn sm" data-action="fleet-care-edit" data-id="${esc(car.id)}">${text}</button>`;
  }

  function draw() {
    const host = $('#care-results');
    if (!host) return;
    const date = today();
    const cars = S.cars.filter(car => matchCar(car, search.trim().toLowerCase()));
    const visible = cars.map(car => ({
      car, items: FIELDS.map(([kind, title]) => ({ title, ...status(kind, valueOf(car.id, kind), date) })),
    }));
    const reminders = visible.flatMap(({ car, items }) => items.filter(item => item.rank < 3).map(item => ({ car, ...item })));
    reminders.sort((a, b) => a.rank - b.rank);
    const badge = item => `<span class="badge ${item.tone}">${esc(item.text)}</span>`;
    host.innerHTML = `
      <section class="care-reminders card">
        <div class="care-heading"><h2>Reminders (${reminders.length})</h2>
          <button type="button" class="btn sm" data-action="fleet-care-calendar">Export date reminders</button>
        </div>
        ${reminders.length ? `<div class="care-alerts">${reminders.map(item => `
          <div class="care-alert"><div><b>${esc(label(item.car))}</b> · ${esc(item.title)}<br>${badge(item)}</div>${updateButton(item.car, 'Update')}</div>`
        ).join('')}</div>` : '<p class="muted">No overdue items, dates due within 30 days, or low fuel for these cars.</p>'}
      </section>
      ${visible.length ? `<div class="care-grid">${visible.map(({ car, items }) => `
        <article class="card care-car">
          <div class="care-heading"><h2>${esc(label(car))} <small class="muted">${esc(car.model)}</small></h2>${updateButton(car)}</div>
          <dl>${items.map(item => `<div><dt>${esc(item.title)}</dt><dd>${badge(item)}</dd></div>`).join('')}</dl>
        </article>`).join('')}</div>` : '<div class="empty">No matching cars.</div>'}`;
  }

  async function load() {
    const version = ++request;
    const result = await api.loadFleetCare();
    if (version === request) rows = new Map(result.map(row => [key(row.car_id, row.kind), row]));
  }

  function report(error) {
    if (['PGRST205', '42P01'].includes(error.code)) return 'Fleet status is waiting for the Supabase database migration.';
    return friendlyError(error);
  }

  async function render() {
    const view = $('#view');
    const active = session;
    view.innerHTML = `
      <div class="care-heading">
        <h1>Fleet status</h1>
        <label><span class="sr-only">Find a car</span><input type="search" id="care-search" placeholder="Find a car" value="${esc(search)}"></label>
        <button type="button" class="btn sm" data-action="fleet-care-refresh">Refresh</button>
      </div>
      <div id="care-results" aria-live="polite"><p class="muted">Loading fleet status…</p></div>`;
    const host = $('#care-results');
    $('#care-search').addEventListener('input', event => {
      search = event.target.value;
      if (host.dataset.loaded) draw();
    });
    try {
      await load();
      if (active !== session || $('#care-results') !== host) return;
      host.dataset.loaded = 'yes';
      draw();
    } catch (error) {
      if (active === session && $('#care-results') === host) host.innerHTML = `<p class="alert amber">${esc(report(error))}</p>`;
    }
  }

  async function edit(carId) {
    const car = S.carMap.get(carId);
    if (!car) return;
    const active = session;
    openModal(`${modalHead(esc(label(car)) + ' · Fleet status')}<div class="modal-body"><p role="status" id="care-edit-loading">Loading current values…</p></div>`, 'sm');
    const loading = $('#care-edit-loading');
    try {
      await load();
    } catch (error) {
      if (active === session && $('#care-edit-loading') === loading) loading.textContent = report(error);
      return;
    }
    if (active !== session || $('#care-edit-loading') !== loading) return;
    const initial = new Map(FIELDS.map(([kind]) => [kind, valueOf(carId, kind)]));
    openModal(`${modalHead(esc(label(car)) + ' · Fleet status')}
      <form id="care-edit">
        <div class="modal-body">
          <div class="form-grid">${FIELDS.map(([kind, title]) => `
            <label class="field"><span>${title}${kind === 'fuel' ? ' (%)' : ''}</span>
              <input name="${kind}" ${kind === 'fuel' ? 'type="number" min="0" max="100" step="1" inputmode="numeric"' : 'type="date" min="1900-01-01" max="9999-12-31"'}
                     value="${esc(initial.get(kind) ?? '')}" ${dueLabels[kind] ? 'aria-describedby="care-tyres-help"' : ''}>
              ${dueLabels[kind] ? `<span class="muted small" id="care-tyres-help">${dueLabels[kind]}</span>` : ''}
            </label>`).join('')}</div>
        </div>
        <div class="modal-foot"><button type="button" class="btn" data-action="close-modal">Close</button><button type="submit" class="btn primary">Save status</button></div>
      </form>`, 'sm');
    const form = $('#care-edit');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const formData = new FormData(form);
      const patch = FIELDS.flatMap(([kind]) => {
        const input = formData.get(kind);
        const value = input === '' ? null : kind === 'fuel' ? Number(input) : input;
        return value === initial.get(kind) ? [] : [{
          car_id: carId, kind, due_on: kind === 'fuel' ? null : value, fuel_pct: kind === 'fuel' ? value : null,
        }];
      });
      if (!patch.length) return closeModal();
      const button = form.querySelector('[type=submit]');
      button.disabled = true;
      try {
        await api.saveFleetCare(patch);
        if (active !== session) return;
        ++request;
        for (const row of patch) rows.set(key(row.car_id, row.kind), row);
        if ($('#care-edit') === form) closeModal();
        if ($('#care-results')) render();
        toast('Fleet status saved.');
      } catch (error) {
        if (active === session && $('#care-edit') === form) {
          toast(report(error), true);
          button.disabled = false;
        }
      }
    });
  }

  function downloadCalendar() {
    const calendarText = text => String(text).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[,;]/g, '\\$&');
    const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
    const date = today();
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BYD Press Fleet//Fleet Status//EN', 'CALSCALE:GREGORIAN'];
    for (const car of S.cars) {
      for (const [kind, title] of FIELDS) {
        if (kind === 'fuel') continue;
        const due = valueOf(car.id, kind);
        if (!due || due < date) continue;
        const summary = calendarText(label(car) + ' - ' + title);
        const day = due.replace(/-/g, '');
        lines.push('BEGIN:VEVENT', 'UID:' + encodeURIComponent(car.id) + '-' + kind + '@byd-press-fleet',
          'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + day, 'SUMMARY:' + summary);
        for (const offset of [30, 7, 0]) {
          if (daysBetween(date, due) >= offset) {
            lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:' + (offset ? '-P' + offset + 'D' : 'PT0M'),
              'DESCRIPTION:' + summary, 'END:VALARM');
          }
        }
        lines.push('END:VEVENT');
      }
    }
    if (lines.length === 4) return toast('No current or upcoming dates to export.');
    lines.push('END:VCALENDAR');
    const url = URL.createObjectURL(new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'fleet-date-reminders.ics';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return { render, edit, downloadCalendar, reset() { ++session; ++request; rows.clear(); search = ''; } };
};
})();
