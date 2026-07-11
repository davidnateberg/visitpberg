// ============================================================================
//  Visit Scheduler — app logic: code gate, schedule grid, booking & cancel.
// ============================================================================
(function () {
  const { SLOTS, CAPACITY, SCHEDULE, TZ_LABEL } = window.CONFIG;
  const CODE_KEY = 'visit_code';
  const TOKENS_KEY = 'visit_tokens'; // { bookingId: cancelToken } for bookings made on THIS device

  function loadTokens() { try { return JSON.parse(localStorage.getItem(TOKENS_KEY)) || {}; } catch (_) { return {}; } }
  function saveTokens(t) { localStorage.setItem(TOKENS_KEY, JSON.stringify(t)); }

  let code = null;
  let role = 'family';   // 'admin' unlocks removing any booking + clearing all
  let bookings = [];
  let pollTimer = null;
  let pending = null; // { date, hour } while the modal is open

  const $ = (id) => document.getElementById(id);

  // ── Formatting helpers ──
  function hourLabel(h) {
    const period = h >= 12 ? 'PM' : 'AM';
    let hr = h % 12; if (hr === 0) hr = 12;
    return `${hr} ${period}`;
  }
  function slotRange(h) { return `${hourLabel(h)} – ${hourLabel(h + 1)}`; }
  function dateLabel(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d); // local midnight — avoids UTC off-by-one
    return {
      dow: dt.toLocaleDateString('en-US', { weekday: 'long' }),
      date: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    };
  }
  function friendlyError(msg) {
    const map = {
      invalid_code: "That code isn't right. Please check it and try again.",
      slot_full: 'Sorry — that hour just filled up.',
      duplicate_name: 'That name is already on this slot.',
      name_required: 'Please enter a name.',
      not_your_booking: 'You can only remove a slot you added on this device.',
      not_authorized: 'That action needs the admin code.',
    };
    if (msg) for (const key in map) if (msg.includes(key)) return map[key];
    return 'Something went wrong. Please try again.';
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ── Data ──
  async function refresh() {
    const rows = await window.API.getBookings(code);
    bookings = Array.isArray(rows) ? rows : [];
    render();
  }
  function slotBookings(date, hour) {
    return bookings.filter((b) => b.slot_date === date && b.slot_hour === hour);
  }

  // ── Render ──
  function render() {
    $('loading').classList.add('hidden');
    $('tz-label').textContent = TZ_LABEL || 'EST';
    const grid = $('grid');
    grid.innerHTML = '';

    SCHEDULE.forEach((date) => {
      const { dow, date: dstr } = dateLabel(date);
      const day = document.createElement('section');
      day.className = 'day';
      day.innerHTML = `<div class="day-head"><div class="dow">${dow}</div><div class="date">${dstr}</div></div>`;

      SLOTS.forEach((hour) => {
        const taken = slotBookings(date, hour);
        const remaining = CAPACITY - taken.length;
        const slot = document.createElement('div');
        slot.className = 'slot' + (remaining <= 0 ? ' full' : '');

        const mine = loadTokens();
        const names = taken.map((b) => {
          const canRemove = role === 'admin' || mine[b.id];
          const title = role === 'admin' ? 'Remove (admin)' : 'Remove your booking';
          return `<span class="chip">${escapeHtml(b.visitor_name)}` +
            (canRemove
              ? `<button type="button" title="${title}" data-cancel="${b.id}" data-name="${escapeHtml(b.visitor_name)}">×</button>`
              : '') +
            `</span>`;
        }).join('');

        slot.innerHTML =
          `<div class="slot-top"><span class="slot-time">${slotRange(hour)}</span>` +
          `<span class="slot-count">${taken.length}/${CAPACITY}</span></div>` +
          (names ? `<div class="names">${names}</div>` : '') +
          (remaining > 0
            ? `<button type="button" class="add" data-add="${date}|${hour}">+ Add your name</button>`
            : `<div class="full-tag">Full</div>`);

        day.appendChild(slot);
      });
      grid.appendChild(day);
    });
  }

  // ── Gate ──
  async function unlock(candidate) {
    code = candidate;
    await refresh(); // throws if the code is invalid
    // Determine role. Graceful fallback keeps login working even before the
    // admin functions exist in the database.
    try { role = await window.API.getRole(candidate); } catch (_) { role = 'family'; }
    localStorage.setItem(CODE_KEY, candidate);
    applyRole();
    render();
    $('gate').classList.add('hidden');
    $('app').classList.remove('hidden');
    startPolling();
  }

  function applyRole() {
    const bar = $('admin-bar');
    if (bar) bar.classList.toggle('hidden', role !== 'admin');
  }

  // ── Polling (keep the grid fresh across devices) ──
  function startPolling() {
    stopPolling();
    pollTimer = setInterval(() => { refresh().catch(() => {}); }, 20000);
    document.addEventListener('visibilitychange', onVisible);
  }
  function stopPolling() { if (pollTimer) clearInterval(pollTimer); pollTimer = null; }
  function onVisible() { if (!document.hidden) refresh().catch(() => {}); }

  // ── Booking modal ──
  function openModal(date, hour) {
    pending = { date, hour };
    const { dow, date: dstr } = dateLabel(date);
    $('modal-title').textContent = 'Add your name';
    $('modal-sub').textContent = `${dow}, ${dstr} · ${slotRange(hour)} ${TZ_LABEL || ''}`.trim();
    $('name-input').value = '';
    $('note-input').value = '';
    $('modal-error').textContent = '';
    $('modal').classList.remove('hidden');
    setTimeout(() => $('name-input').focus(), 30);
  }
  function closeModal() { $('modal').classList.add('hidden'); pending = null; }

  // ── Wire up events ──
  function init() {
    $('gate-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('gate-error').textContent = '';
      const candidate = $('code-input').value.trim();
      if (!candidate) { $('gate-error').textContent = 'Please enter the code.'; return; }
      $('gate-submit').disabled = true;
      try {
        await unlock(candidate);
      } catch (err) {
        code = null;
        $('gate-error').textContent = friendlyError(err.message);
      } finally {
        $('gate-submit').disabled = false;
      }
    });

    $('signout').addEventListener('click', () => {
      localStorage.removeItem(CODE_KEY);
      location.reload();
    });

    const clearBtn = $('admin-clear');
    if (clearBtn) clearBtn.addEventListener('click', async () => {
      if (role !== 'admin') return;
      if (!confirm('Remove ALL bookings from the entire schedule? This cannot be undone.')) return;
      if (!confirm('Are you absolutely sure? Every name on every day will be deleted.')) return;
      try {
        await window.API.adminClear(code);
        saveTokens({});
        await refresh();
        alert('The schedule has been cleared.');
      } catch (err) {
        alert(friendlyError(err.message));
      }
    });

    $('modal-cancel').addEventListener('click', closeModal);
    $('modal').addEventListener('click', (e) => { if (e.target === $('modal')) closeModal(); });

    $('modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('modal-error').textContent = '';
      const name = $('name-input').value.trim();
      if (!name) { $('modal-error').textContent = 'Please enter a name.'; return; }
      $('modal-confirm').disabled = true;
      try {
        const res = await window.API.bookSlot(code, pending.date, pending.hour, name, $('note-input').value.trim());
        if (res && res.id && res.token) { const t = loadTokens(); t[res.id] = res.token; saveTokens(t); }
        closeModal();
        await refresh();
      } catch (err) {
        $('modal-error').textContent = friendlyError(err.message);
        refresh().catch(() => {}); // reflect current state if the slot just filled
      } finally {
        $('modal-confirm').disabled = false;
      }
    });

    $('grid').addEventListener('click', async (e) => {
      const add = e.target.closest('[data-add]');
      if (add) {
        const [date, hour] = add.getAttribute('data-add').split('|');
        openModal(date, Number(hour));
        return;
      }
      const cancel = e.target.closest('[data-cancel]');
      if (cancel) {
        const id = cancel.getAttribute('data-cancel');
        const name = cancel.getAttribute('data-name');
        const tokens = loadTokens();
        if (!confirm(`Remove ${name} from this time?`)) return;
        try {
          if (role === 'admin' && !tokens[id]) {
            await window.API.adminCancel(code, id);
          } else {
            await window.API.cancelSlot(code, id, tokens[id]);
          }
          delete tokens[id]; saveTokens(tokens);
          await refresh();
        } catch (err) {
          alert(friendlyError(err.message));
        }
      }
    });
  }

  // ── Boot ──
  (async function boot() {
    init();
    const saved = localStorage.getItem(CODE_KEY);
    if (saved) {
      try { await unlock(saved); return; }
      catch (_) { localStorage.removeItem(CODE_KEY); }
    }
    $('gate').classList.remove('hidden');
  })();
})();
