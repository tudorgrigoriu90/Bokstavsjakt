import {
  FREE_MAX_PLAYERS,
  isValidPassword,
  MAX_ROUNDS,
  MIN_PLAYERS,
  MIN_ROUNDS,
  PRO_MAX_PLAYERS,
  REVIEW_TIMERS,
  TIME_PRESET_KEYS,
  validateSettings,
  type ChatMode,
  type LateJoinScore,
  type ReviewTimer,
  type RoomSettings,
  type TimePreset,
} from '@bokstavsjakt/game-core';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { roomCountry } from '@/countries';
import { toApiError, type ApiErrorCode } from '../../api/errors';
import { callRpc } from '../../api/rpc';
import { Button } from '../../components/Button';
import { ListRow } from '../../components/ListRow';
import { Screen } from '../../components/Screen';
import { SegmentedControl } from '../../components/SegmentedControl';
import { Stepper } from '../../components/Stepper';
import { Text } from '../../components/Text';
import { TextField } from '../../components/TextField';
import { showToast } from '../../components/Toast';
import { ToggleRow } from '../../components/ToggleRow';
import { TopBar } from '../../components/TopBar';
import { errorMessage, useT } from '../../i18n';
import { useEntitlements } from '../../stores/entitlements';
import { useRoom } from '../../stores/room';
import { useRoomDraft } from '../../stores/roomDraft';
import { useAgeConfirmed } from '../../stores/session';
import { useSettings } from '../../stores/settings';
import { useTheme } from '../../theme/useTheme';
import { useFeatureFlag } from '../../version/appVersion';
import { DownloadAppLink } from '../../pro/DownloadApp';
import { purchasesAvailable } from '../../pro/upsell';
import { COUNTRY_FLAGS, useCountryName } from '../country/country';
import { ErrorState } from '../errors/ErrorState';
import { LetterSheet } from './LetterSheet';

type Field = 'maxPlayers' | 'categories' | 'letters' | 'password' | 'form';

/** Where a server error is shown (docs/design/03 "Submitting"). */
const FIELD_BY_CODE: Partial<Record<ApiErrorCode, Field>> = {
  pro_required: 'maxPlayers',
  custom_category_limit: 'categories',
  pack_required: 'categories',
  profanity: 'categories',
  invalid_settings: 'form',
};

const STOP_RULES = ['all_filled', 'half_filled', 'any_filled', 'time_only'] as const;

function fieldForPath(path: string): Field {
  const root = path.split('.')[0];
  return root === 'maxPlayers' || root === 'categories' || root === 'letters' || root === 'password'
    ? root
    : 'form';
}

/** `detail.field` of a settings error (docs/API.md §6), e.g. "categories.3.name". */
function detailField(detail: string | null): string | null {
  try {
    const parsed: unknown = JSON.parse(detail ?? '');
    return parsed && typeof parsed === 'object' && 'field' in parsed
      ? String((parsed as { field: unknown }).field)
      : null;
  } catch {
    return null;
  }
}

/** The category a path such as "categories.3.name" points at, if any. */
function categoryAt(path: string | null, categories: readonly { name: string }[]): string | null {
  const match = /^categories\.(\d+)/u.exec(path ?? '');
  return match ? (categories[Number(match[1])]?.name ?? null) : null;
}

function bannedUntil(detail: string | null): string | undefined {
  try {
    const parsed: unknown = JSON.parse(detail ?? '');
    return parsed && typeof parsed === 'object' && 'until' in parsed
      ? String((parsed as { until: unknown }).until)
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Create room (docs/design/03, FR-020): every setting with the BJ-112 defaults. Client-side
 * checks mirror `validateSettings`; the server enforces them again. The only upsell is the calm
 * note at the free limit of 10 players (FR-124).
 */
export interface CreateRoomScreenProps {
  /**
   * Edit mode (`/room/[id]/settings`, BJ-158): the same form for the room's current settings,
   * saved with `update_room_settings`. The room must be the one in the room store.
   */
  editRoomId?: string;
}

export function CreateRoomScreen({ editRoomId }: CreateRoomScreenProps = {}) {
  const t = useT();
  const countryName = useCountryName();
  const room = useRoom((s) =>
    editRoomId && s.data?.snapshot.room.id === editRoomId ? s.data.snapshot : null,
  );
  const editing = editRoomId !== undefined;
  // Edit mode starts from the room's settings, once per visit (the picker edits the same draft).
  const [loadedFrom] = useState(() => {
    // A draft for another country (the player switched since) starts over in the new one.
    const country = useSettings.getState().gameLanguage;
    if (!editRoomId && useRoomDraft.getState().settings.language !== country) {
      useRoomDraft.getState().reset();
    }
    if (room) {
      useRoomDraft.setState({
        settings: JSON.parse(JSON.stringify(room.room.settings)) as RoomSettings,
        passwordOn: room.room.hasPassword,
        password: '',
      });
    }
    return room;
  });
  const { spacing } = useTheme();
  const draft = useRoomDraft();
  const { settings } = draft;
  // The draft is always in a country of this build; the narrowing only keeps the types total.
  const roomLang = roomCountry(settings.language);
  const ent = useEntitlements();
  const adult = useAgeConfirmed();
  // Free text can be switched off for everyone without a release (BJ-331); the server agrees.
  // A public room (BJ-383) never has a password or free chat: the server refuses both there.
  const isPublic = loadedFrom?.room.isPublic === true;
  const freeChat = useFeatureFlag('freeTextChat') && !isPublic;
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [lettersOpen, setLettersOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [banned, setBanned] = useState<{ until?: string } | null>(null);

  useEffect(() => {
    if (!useEntitlements.getState().loaded) void useEntitlements.getState().refresh();
  }, []);

  const update = (patch: Partial<RoomSettings>) => {
    draft.update(patch);
    setErrors({});
  };
  // A room keeps the size it already has (BJ-467: opened under the old free limit of 10, or handed
  // over by a Pro host); only raising it past the free limit needs Pro. The server agrees.
  const freeMaxPlayers = Math.max(FREE_MAX_PLAYERS, loadedFrom?.room.settings.maxPlayers ?? 0);
  const maxPlayersLimit = ent.pro ? PRO_MAX_PLAYERS : freeMaxPlayers;
  const showUpsell = !ent.pro && settings.maxPlayers >= freeMaxPlayers;

  async function submit() {
    const check = validateSettings(settings, {
      isPro: ent.pro,
      ownedPacks: ent.packs,
      allPacks: ent.allPacks,
      freeMaxPlayers,
    });
    if (!check.ok) {
      const field = fieldForPath(check.path);
      const name = categoryAt(check.path, settings.categories);
      const message =
        field === 'letters' ? t('createRoom.letters.min') : errorMessage(t, check.code);
      setErrors({ [field]: name ? `${name}: ${message}` : message });
      return;
    }
    // Editing a room that has a password: an empty field keeps it.
    const keepPassword = editing && loadedFrom?.room.hasPassword === true && draft.password === '';
    if (
      draft.passwordOn &&
      !keepPassword &&
      (draft.password.length === 0 || !isValidPassword(draft.password))
    ) {
      setErrors({ password: t('createRoom.passwordHelp') });
      return;
    }
    setBusy(true);
    try {
      if (editRoomId) {
        const password = !draft.passwordOn
          ? loadedFrom?.room.hasPassword
            ? { password: null }
            : {}
          : keepPassword
            ? {}
            : { password: draft.password };
        const snapshot = await callRpc('update_room_settings', {
          roomId: editRoomId,
          settings,
          ...password,
        });
        useRoom.getState().receiveSnapshot(snapshot);
        draft.reset();
        router.back();
        return;
      }
      const snapshot = await callRpc('create_room', {
        settings,
        ...(draft.passwordOn ? { password: draft.password } : {}),
      });
      useRoom.getState().receiveSnapshot(snapshot);
      draft.reset();
      router.replace(`/room/${snapshot.room.id}`);
    } catch (err) {
      const e = toApiError(err);
      const path = detailField(e.detail);
      const field = FIELD_BY_CODE[e.code] && path ? fieldForPath(path) : FIELD_BY_CODE[e.code];
      const name = categoryAt(path, settings.categories);
      const message = errorMessage(t, e.code);
      if (e.code === 'banned') setBanned({ until: bannedUntil(e.detail) });
      else if (field) setErrors({ [field]: name ? `${name}: ${message}` : message });
      else showToast(errorMessage(t, e.code), 'error');
    } finally {
      setBusy(false);
    }
  }

  if (banned) return <ErrorState code="banned" params={banned} />;
  if (editing && !loadedFrom) return <ErrorState code="not_member" />;

  const fieldError = (field: Field) =>
    errors[field] ? (
      <Text testID={`${field}-error`} color="dangerText" accessibilityLiveRegion="polite">
        {`⚠ ${errors[field]}` /* i18n-ignore: warning glyph */}
      </Text>
    ) : null;

  const categoryNames = settings.categories.map((c) => c.name).join(' · ');

  return (
    <>
      <Screen
        header={
          <TopBar
            title={editing ? t('createRoom.settingsTitle') : t('createRoom.title')}
            onBack={() => router.back()}
            backLabel={t('a11y.back')}
          />
        }
        footer={
          <View testID="create-actions">
            <Button
              label={editing ? t('createRoom.saveSettings') : t('createRoom.submit')}
              onPress={() => void submit()}
              loading={busy}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.sm }}>
          <ListRow
            testID="room-country"
            label={t('createRoom.country')}
            value={`${COUNTRY_FLAGS[roomLang]} ${countryName(roomLang)}`}
            accessibilityLabel={`${t('createRoom.country')}: ${countryName(roomLang)}`}
          />
          <ListRow
            label={t('createRoom.categories', { count: settings.categories.length })}
            value={t('createRoom.change')}
            accessibilityLabel={`${t('createRoom.categories', { count: settings.categories.length })}. ${categoryNames}`}
            onPress={() => router.push('/room/create/categories')}
          />
          <Text variant="caption" color="textMuted" numberOfLines={2}>
            {categoryNames}
          </Text>
          {fieldError('categories')}

          <Stepper
            label={t('createRoom.rounds')}
            value={settings.rounds}
            min={MIN_ROUNDS}
            max={MAX_ROUNDS}
            onChange={(rounds) => update({ rounds })}
            testID="rounds"
          />
          <Stepper
            label={t('createRoom.maxPlayers')}
            value={settings.maxPlayers}
            min={Math.max(MIN_PLAYERS, loadedFrom?.players.length ?? 0)}
            max={maxPlayersLimit}
            onChange={(maxPlayers) => update({ maxPlayers })}
            testID="maxPlayers"
          />
          {showUpsell && !purchasesAvailable() ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Text color="textMuted" style={{ flex: 1 }}>
                {t('upsell.web')}
              </Text>
              <DownloadAppLink />
            </View>
          ) : null}
          {showUpsell && purchasesAvailable() ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Text color="textMuted" style={{ flex: 1 }}>
                {t('upsell.maxPlayers')}
              </Text>
              <Button
                variant="link"
                label={t('upsell.readMore')}
                onPress={() => router.push('/store')}
              />
            </View>
          ) : null}
          {fieldError('maxPlayers')}

          <SegmentedControl<TimePreset>
            label={t('createRoom.time.label')}
            options={TIME_PRESET_KEYS.map((value) => ({
              value,
              label: t(`createRoom.time.${value}`),
            }))}
            value={settings.timePreset}
            onChange={(timePreset) => update({ timePreset })}
          />
          <SegmentedControl<(typeof STOP_RULES)[number]>
            label={t('createRoom.stopRule.label')}
            options={STOP_RULES.map((value) => ({
              value,
              label: t(`createRoom.stopRule.${value}`),
            }))}
            value={settings.stopRule}
            onChange={(stopRule) => update({ stopRule })}
          />
          <SegmentedControl<string>
            label={t('createRoom.reviewTimer.label')}
            options={REVIEW_TIMERS.map((s) => ({
              value: String(s),
              label:
                s === 0
                  ? t('createRoom.reviewTimer.host')
                  : t('createRoom.reviewTimer.seconds', { count: s }),
            }))}
            value={String(settings.reviewTimer)}
            onChange={(v) => update({ reviewTimer: Number(v) as ReviewTimer })}
          />

          <ListRow
            label={t('createRoom.letters.label', { count: settings.letters.length })}
            value={t('createRoom.change')}
            accessibilityLabel={t('createRoom.letters.label', { count: settings.letters.length })}
            onPress={() => setLettersOpen(true)}
          />
          {fieldError('letters')}

          <SegmentedControl<ChatMode>
            label={t('createRoom.chat.label')}
            options={[
              { value: 'off', label: t('createRoom.chat.off') },
              { value: 'phrases', label: t('createRoom.chat.phrases') },
              ...(freeChat
                ? [{ value: 'free' as const, label: t('createRoom.chat.free'), disabled: !adult }]
                : []),
            ]}
            value={!freeChat && settings.chatMode === 'free' ? 'phrases' : settings.chatMode}
            onChange={(chatMode) => update({ chatMode })}
          />
          {adult || !freeChat ? null : (
            <Text variant="caption" color="textMuted">
              {t('createRoom.chat.freeHint')}
            </Text>
          )}
          <ToggleRow
            label={t('createRoom.soleSurvivor')}
            value={settings.soleSurvivorBonus}
            onChange={(soleSurvivorBonus) => update({ soleSurvivorBonus })}
          />
          <ToggleRow
            label={t('createRoom.hostOverride')}
            value={settings.hostOverride}
            onChange={(hostOverride) => update({ hostOverride })}
          />
          <SegmentedControl<LateJoinScore>
            label={t('createRoom.lateJoin.label')}
            options={[
              { value: 'zero', label: t('createRoom.lateJoin.zero') },
              { value: 'lowest', label: t('createRoom.lateJoin.lowest') },
            ]}
            value={settings.lateJoinScore}
            onChange={(lateJoinScore) => update({ lateJoinScore })}
          />
          {isPublic ? null : (
            <>
              <ToggleRow
                label={t('createRoom.password')}
                value={draft.passwordOn}
                onChange={(passwordOn) => {
                  draft.setPassword({ passwordOn });
                  setErrors({});
                }}
              />
              {draft.passwordOn ? (
                <View style={{ gap: spacing.xs }}>
                  <TextField
                    label={t('createRoom.password')}
                    value={draft.password}
                    onChangeText={(password) => {
                      draft.setPassword({ password });
                      setErrors({});
                    }}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={12}
                    hint={t('createRoom.passwordHelp')}
                    testID="password-field"
                  />
                  <Button
                    variant="link"
                    label={
                      showPassword ? t('createRoom.hidePassword') : t('createRoom.showPassword')
                    }
                    onPress={() => setShowPassword((v) => !v)}
                  />
                  {fieldError('password')}
                </View>
              ) : null}
            </>
          )}
          {fieldError('form')}
        </View>
      </Screen>
      <LetterSheet
        visible={lettersOpen}
        language={settings.language}
        letters={settings.letters}
        onChange={(letters) => update({ letters })}
        onClose={() => setLettersOpen(false)}
      />
    </>
  );
}
