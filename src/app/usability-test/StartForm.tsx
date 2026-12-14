'use client';

import { useActionState } from 'react';
import Notice from '@/components/Notice';
import SubmitButton from '@/components/SubmitButton';
import { startStudyAction, type StudyState } from './actions';

export default function StartForm({ invite }: { invite: string }) {
  const [state, action] = useActionState<StudyState, FormData>(startStudyAction, null);
  return (
    <form action={action} className="study-start">
      {state?.error && <Notice kind="error"><p>{state.error}</p></Notice>}
      <input type="hidden" name="invite" value={invite} />
      <label className="checkbox">
        <input type="checkbox" name="consent" value="yes" required />
        <span>I agree to take part. My answers are anonymous and I can stop at any time.</span>
      </label>
      <SubmitButton className="btn" pendingText="Starting…">Start the test</SubmitButton>
    </form>
  );
}
