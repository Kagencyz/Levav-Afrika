/** Today in Zambia (UTC+2), as YYYY-MM-DD: a request at 01:00 in Lusaka gets Lusaka's date. */
export const lusakaToday = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lusaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
