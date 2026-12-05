import { DEFAULT_AVATAR_ID, getAvatar } from '@bokstavsjakt/content';
import { useState } from 'react';

import { ApiError, type ApiErrorCode } from '../../api/errors';
import { updateProfile } from '../../api/profile';
import { AvatarPicker } from '../../components/AvatarPicker';
import { Button } from '../../components/Button';
import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';
import { TextField } from '../../components/TextField';
import { showToast } from '../../components/Toast';
import { TopBar } from '../../components/TopBar';
import { errorMessage, useT } from '../../i18n';
import { cleanNickname, isValidNickname, NICKNAME_MAX } from '../../lib/nickname';
import { useSession } from '../../stores/session';

/** Server codes shown under the nickname field; everything else is a snackbar. */
const FIELD_ERRORS: readonly ApiErrorCode[] = ['invalid_nickname', 'profanity'];

export interface ProfileScreenProps {
  onDone: () => void;
  /** "edit" is the same form opened from Profil/Inställningar (docs/design/16): Spara + back. */
  mode?: 'onboarding' | 'edit';
  onBack?: () => void;
}

/** Nickname + avatar on one screen (FR-002, docs/design/01-onboarding.md step B). */
export function ProfileScreen({ onDone, mode = 'onboarding', onBack }: ProfileScreenProps) {
  const editing = mode === 'edit';
  const t = useT();
  const profile = useSession((s) => s.profile);
  const setProfile = useSession((s) => s.setProfile);
  const [nickname, setNickname] = useState(profile?.nickname ?? '');
  const [avatar, setAvatar] = useState(
    profile?.avatar && getAvatar(profile.avatar) ? profile.avatar : DEFAULT_AVATAR_ID,
  );
  const [touched, setTouched] = useState(false);
  const [serverError, setServerError] = useState<ApiErrorCode | null>(null);
  const [saving, setSaving] = useState(false);

  const valid = isValidNickname(nickname);
  const localError = touched && !valid && cleanNickname(nickname).length > 0;
  const error = serverError
    ? errorMessage(t, serverError)
    : localError
      ? errorMessage(t, 'invalid_nickname')
      : null;

  async function save() {
    setSaving(true);
    setServerError(null);
    try {
      const next = await updateProfile({ nickname: cleanNickname(nickname), avatar });
      setProfile(next);
      onDone();
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'unknown';
      if (FIELD_ERRORS.includes(code)) setServerError(code);
      else showToast(errorMessage(t, code), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen
      header={
        <TopBar
          title={editing ? t('profile.edit') : t('onboarding.profile.title')}
          onBack={onBack}
          backLabel={t('a11y.back')}
        />
      }
      footer={
        <Button
          label={editing ? t('common.save') : t('onboarding.profile.continue')}
          onPress={() => void save()}
          disabled={!valid}
          loading={saving}
        />
      }
    >
      <TextField
        label={t('onboarding.profile.nickname')}
        hint={t('onboarding.profile.nicknameHelp')}
        accessibilityHint={t('onboarding.profile.nicknameHint')}
        error={error}
        value={nickname}
        onChangeText={(v) => {
          setNickname(v);
          setServerError(null);
        }}
        onBlur={() => setTouched(true)}
        maxLength={NICKNAME_MAX}
        showCounter
        autoFocus
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="done"
        testID="nickname"
      />
      <Text variant="label" color="textMuted">
        {t('onboarding.profile.avatar')}
      </Text>
      <AvatarPicker value={avatar} onChange={setAvatar} />
    </Screen>
  );
}
