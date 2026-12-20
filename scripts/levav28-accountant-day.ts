// Runs one Levav 28 accountant day end to end and prints what the person sees,
// then the internal log. Usage:
//   npx tsx scripts/levav28-accountant-day.ts [--day=1] [--option=trace_and_post]
// Nothing is saved: attempts are not persisted until the database slice is approved.
import { answerAnchorDay, openAnchorDay } from '../server/lib/levav28/day.js';
import { LevelNotConfirmedError } from '../server/lib/levav28/model.js';
import { PACKS } from '../server/lib/levav28/packs.js';

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...rest] = arg.replace(/^--/, '').split('=');
    return [key, rest.join('=')];
  }),
);
const day = Number(args.day ?? 1);
const pack = PACKS['accountant.staff.v1'];
const level = 'staff_accountant';
const recordedAt = new Date();

console.log('== 1. Open the day (what the person sees)');
const event = openAnchorDay(pack, level, true, day);
console.log(JSON.stringify(event, null, 2));

console.log('\n== 2. The person answers');
const optionId = args.option ?? event.options[0]!.id;
const { feedback, log } = answerAnchorDay({
  pack,
  level,
  levelConfirmed: true,
  day,
  attemptId: `demo-${recordedAt.getTime()}`,
  optionId,
  recordedAt,
});
console.log(`Feedback shown to the person: ${feedback}`);

console.log('\n== 3. Internal log (stored for review, never shown)');
console.log(JSON.stringify(log, null, 2));

console.log('\n== 4. Refusals');
try {
  openAnchorDay(pack, level, false, day);
} catch (error) {
  console.log(`unconfirmed level -> ${error instanceof LevelNotConfirmedError ? 'refused (LevelNotConfirmedError)' : 'UNEXPECTED'}`);
}
try {
  answerAnchorDay({ pack, level, levelConfirmed: true, day, attemptId: 'x', optionId: 'not_an_option', recordedAt });
} catch (error) {
  console.log(`unknown option -> refused (${(error as Error).message})`);
}
