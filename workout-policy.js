// Pure policy functions for LiftLog V2.2. No storage or network access.
const dateFormat = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Detroit',year:'numeric',month:'2-digit',day:'2-digit'});
export function detroitDay(at = new Date()) {
  const date = new Date(at);
  if (!Number.isFinite(date.getTime())) throw new Error('Invalid date or timestamp');
  const parts = Object.fromEntries(dateFormat.formatToParts(date).map(p=>[p.type,p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
export function workoutAccess(date, at = new Date()) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date) throw new Error('Invalid workout date');
  const today=detroitDay(at);
  return date===today?'today':date>today?'future':'past';
}
export function assertCanStart(date, at = new Date()) {
  if (workoutAccess(date,at)!=='today') throw new Error('Start workouts only on today’s Detroit date. Request a schedule change through ChatGPT.');
}
// Valid overnight drafts retain their original date. Do not discard invalid legacy drafts.
export function canWriteDraft(session, at = new Date()) {
  if (!session || session.status!=='active') return false;
  try { return workoutAccess(session.date,at)!=='future' && session.date===detroitDay(session.startedAt) && Date.parse(session.startedAt)<=new Date(at).getTime(); }
  catch { return false; }
}
export function assertCanWriteDraft(session,at=new Date()) {
  if (!canWriteDraft(session,at)) throw new Error('Draft date does not match its original Detroit start date. Keep it or export a backup before resolving.');
}
export function rollSelectedDate(selected,previousToday,at=new Date()) {
  return selected===previousToday?detroitDay(at):selected;
}
