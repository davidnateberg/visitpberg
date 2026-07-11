// ============================================================================
//  Visit Scheduler — configuration
//  Edit the values below. Everything here is SAFE to commit publicly: the
//  Supabase anon key grants no access on its own — all data is gated by the
//  access code, which is verified on Supabase's servers and never stored here.
// ============================================================================

window.CONFIG = {
  // From Supabase → Project Settings → Data API / API Keys
  SUPABASE_URL:      'https://zdenfpjvzfcdlrqcjncn.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpkZW5mcGp2emZjZGxycWNqbmNuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM3MjUzMzgsImV4cCI6MjA5OTMwMTMzOH0.H7KFNqfeH5Yppqve4wJlGYPTMbhcIqrHpWgy4cHvMlg',

  // Visiting hours as slot START hours in 24h time.
  // noon–5pm = 12,13,14,15,16 (the 4pm slot runs 4–5pm).
  SLOTS: [12, 13, 14, 15, 16],

  // How many people may share one slot.
  CAPACITY: 2,

  // Timezone label shown in the UI (display only — no conversion is done).
  TZ_LABEL: 'EST',

  // The dates families can sign up for (YYYY-MM-DD).
  // Currently: the two weeks of Jul 10–23, 2026. Edit this list to change.
  SCHEDULE: [
    '2026-07-10',
    '2026-07-11',
    '2026-07-12',
    '2026-07-13',
    '2026-07-14',
    '2026-07-15',
    '2026-07-16',
    '2026-07-17',
    '2026-07-18',
    '2026-07-19',
    '2026-07-20',
    '2026-07-21',
    '2026-07-22',
    '2026-07-23',
  ],
};
