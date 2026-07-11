// ============================================================================
//  Visit Scheduler — Supabase RPC client. No libraries, just fetch().
//  Every call goes to a SECURITY DEFINER database function that checks the
//  access code server-side before touching any data.
// ============================================================================
(function () {
  const { SUPABASE_URL, SUPABASE_ANON_KEY } = window.CONFIG;

  async function rpc(fn, body) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }

    if (!res.ok) {
      const msg = (data && (data.message || data.hint)) || String(data) || 'request_failed';
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  window.API = {
    getBookings: (code) => rpc('get_bookings', { p_code: code }),
    // returns { id, token } — the token is the private key to cancel this booking
    bookSlot: (code, date, hour, name, note) =>
      rpc('book_slot', { p_code: code, p_date: date, p_hour: hour, p_name: name, p_note: note || null }),
    cancelSlot: (code, id, token) => rpc('cancel_slot', { p_code: code, p_id: id, p_token: token }),
    getRole: (code) => rpc('get_role', { p_code: code }),          // 'admin' | 'family'
    adminCancel: (code, id) => rpc('admin_cancel', { p_code: code, p_id: id }),
    adminClear: (code) => rpc('admin_clear', { p_code: code }),
  };
})();
