import { Banner } from '@/components/Banner';
import { useT } from '@/i18n';
import { useAnswers } from '@/stores/answers';

/**
 * BJ-374 (audit APP-3): tells the player when their answers for this round did not arrive, so a
 * zero is never a mystery. `too_late`: the round closed first; `failed`: refused for good.
 */
export function LostSubmission({ roundId }: { roundId: string | null | undefined }) {
  const t = useT();
  const status = useAnswers((s) =>
    roundId && s.roundId === roundId && (s.status === 'too_late' || s.status === 'failed')
      ? s.status
      : null,
  );
  if (!status) return null;
  return (
    <Banner
      testID="lost-submission"
      text={status === 'too_late' ? t('answering.lostLate') : t('answering.lostFailed')}
    />
  );
}
