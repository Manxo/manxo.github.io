/* Front-end settings. Column names live in Code.gs (the COLUMNS block), not here:
   the backend sends the page tidy, fixed field names, so swapping your dataset's
   columns never means touching the front end. */
const CONFIG = {
  // Web app URL from Apps Script (Deploy > Manage deployments), ending in /exec.
  // While this still says YOUR_..., the app runs on sample data (demo mode).
  SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbxt8WZok0OwM2GKLK4effVp9864Up7MBGRtxQOgJcGnkYbBUxCJG6yr4-LPAhFywacn4g/exec',

  // Attendance periods shown in the "Select Period" dropdown. First one is the default.
  PERIODS: [
    { label: '16 Sept – 16 Oct 2024', start: '2026-09-16', end: '2026-12-16' },
  ],

  // Days with no attendance expected. 0 = Sunday, 1 = Monday ... 6 = Saturday.
  NOT_SCHEDULED_WEEKDAYS: [0],

  // Labels for the two daily sessions (keys must stay AM and PM).
  SESSIONS: { AM: 'Resumption (AM)', PM: 'Close of Business (PM)' },
};
