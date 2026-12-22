import { fork } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CLASSES, type ClassId } from '@damn/shared';
import { findWarnings } from './ranges.js';
import { render, reportOn, reportOnParty, type ClassReport } from './report.js';

/** Prints the balance report. In CI it also becomes the summary of the run, with warnings. */

const [, , classId] = process.argv;

/** Each class runs in its own process, so that the report takes seconds. */
const inOwnProcess = (id: ClassId) =>
  new Promise<ClassReport>((resolve, reject) => {
    // NaN and Infinity do not survive JSON.
    const child = fork(fileURLToPath(import.meta.url), [id], { serialization: 'advanced' });
    child.once('message', (report) => resolve(report as ClassReport));
    child.once('error', reject);
    child.once('exit', (code) => reject(new Error(`The simulation of ${id} ended with ${code}`)));
  });

if (classId) {
  process.send?.(reportOn(classId as ClassId));
} else {
  const running = Promise.all(CLASSES.map(({ id }) => inOwnProcess(id)));
  const party = reportOnParty();
  const reports = await running;
  const warnings = findWarnings(reports, party);
  const report = render(reports, party, warnings);
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
  if (process.env.GITHUB_ACTIONS)
    for (const warning of warnings) console.log(`::warning title=Balance::${warning}`);
}
