import { updateProfile } from '@/api/profile';
import { toApiError } from '@/api/errors';
import { showToast } from '@/components/Toast';
import { ToggleRow } from '@/components/ToggleRow';
import { errorMessage, useT } from '@/i18n';
import { useEntitlements } from '@/stores/entitlements';
import { useSession } from '@/stores/session';

/**
 * "Visa Pro-märke" (FR-121): Pro players choose whether others see their badge in lobbies. Saved
 * through `update_profile.showProBadge`; the room view only shows the badge when this is on AND
 * the server says the player has Pro. Rendered for Pro players only, so it never upsells.
 */
export function ProBadgeToggle() {
  const t = useT();
  const pro = useEntitlements((s) => s.pro);
  const profile = useSession((s) => s.profile);
  if (!pro || !profile) return null;

  const change = async (showProBadge: boolean) => {
    const { setProfile } = useSession.getState();
    setProfile({ ...profile, showProBadge });
    try {
      setProfile(await updateProfile({ showProBadge }));
    } catch (err) {
      setProfile(profile);
      showToast(errorMessage(t, toApiError(err).code), 'error');
    }
  };

  return (
    <ToggleRow
      label={t('settings.showProBadge')}
      help={t('settings.showProBadgeHelp')}
      value={profile.showProBadge}
      onChange={(v) => void change(v)}
    />
  );
}
