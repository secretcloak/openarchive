import { currentStudy } from '@/lib/server/study';
import { env } from '@/lib/server/env';
import { STUDY_ACCOUNT_FROM_TASK, STUDY_TASKS, STUDY_TASK_COUNT } from '@/lib/study';
import StudyBarForms from './StudyBarForms';

/**
 * The usability test's task bar (issue #10). Shown at the bottom of every page while a
 * participant is taking the test on this browser, and nowhere else.
 */
export default async function StudyBar() {
  const s = await currentStudy();
  if (!s || s.currentTask > STUDY_TASK_COUNT) return null;
  const def = STUDY_TASKS[s.currentTask - 1];
  const ctx = { appUrl: env.APP_URL, username: s.testUsername, password: s.testPassword };
  return (
    <aside className="study-bar" aria-label="Usability test">
      <StudyBarForms
        task={s.currentTask}
        count={STUDY_TASK_COUNT}
        rating={!s.taskStartedAt}
        text={def.text(ctx)}
        material={def.material?.(ctx) ?? null}
        input={def.input ?? null}
        account={s.currentTask >= STUDY_ACCOUNT_FROM_TASK ? { username: s.testUsername ?? '', password: s.testPassword ?? '' } : null}
      />
    </aside>
  );
}
