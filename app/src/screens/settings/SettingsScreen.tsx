import { useState } from 'react';
import { Linking } from 'react-native';

import { ListRow, SectionHeader } from '@/components/ListRow';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Text } from '@/components/Text';
import { ToggleRow } from '@/components/ToggleRow';
import { TopBar } from '@/components/TopBar';
import { languageMeta, useT } from '@/i18n';
import { haptic } from '@/lib/feedback';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { disableInvitePush, enableInvitePush } from '@/notifications/invitePush';
import { requestNotificationPermission } from '@/notifications/reminders';
import {
  useSettings,
  type AnswerLayout,
  type ChatDefault,
  type GameLanguage,
  type Language,
  type ThemePreference,
} from '@/stores/settings';

import {
  COUNTRY_FLAGS,
  switchCountry,
  useCountryName,
  useListedCountries,
  useListedLanguages,
} from '../country/country';
import { ProBadgeToggle } from './ProBadgeToggle';
import { getAppInfo } from '@/config/appInfo';
import { openExternal } from '@/lib/openExternal';
import { useFeatureFlag } from '@/version/appVersion';
import { useAgeConfirmed } from '@/stores/session';
import { GoogleAccountSection } from '@/account/GoogleAccountSection';

import { ReminderTimeDialog } from './ReminderTimeDialog';

export interface SettingsScreenProps {
  onBack: () => void;
  onOpenBlocked: () => void;
  onOpenAbout: () => void;
  /** "Så spelar du" (BJ-484): the rules and the game's words, first in Settings. */
  onOpenHowToPlay?: () => void;
  /** Profile editing (nickname + avatar); the row is disabled until a handler is given. */
  onEditProfile?: () => void;
  /** "Exportera mina data" (FR-112). */
  onExport?: () => void;
  /** "Radera mina data" tap 1 (FR-111). */
  onDelete?: () => void;
  /** Players under 13 never get free chat (FR-006). */
  under13: boolean;
}

/**
 * Settings (FR-110, docs/design/17-settings.md). Every change applies immediately and is synced to
 * `profiles.settings` by `settingsSync`. "Din data" (export, delete) sits right under the profile
 * so it is visible without scrolling on a 5" phone (BJ-250 AC2).
 */
export function SettingsScreen({
  onBack,
  onOpenBlocked,
  onOpenAbout,
  onOpenHowToPlay,
  onEditProfile,
  onExport,
  onDelete,
  under13,
}: SettingsScreenProps) {
  const t = useT();
  const freeChat = useFeatureFlag('freeTextChat');
  const googleLinking = useFeatureFlag('googleLinking');
  // Store UGC policies want the support address reachable from Settings (FR-095, BJ-235).
  const contactEmail = getAppInfo().contactEmail;
  const s = useSettings();
  const countryName = useCountryName();
  const countries = useListedCountries();
  const languages = useListedLanguages();
  const adult = useAgeConfirmed();
  const reducedMotion = useReducedMotion();
  const [timeOpen, setTimeOpen] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [pushNote, setPushNote] = useState<string | null>(null);

  // Opt-in (FR-100): the OS permission is asked only when the player turns the reminder on.
  const toggleReminder = async (on: boolean) => {
    if (!on) {
      s.update({ reminderEnabled: false });
      return;
    }
    const granted = await requestNotificationPermission();
    setPermissionDenied(!granted);
    if (granted) s.update({ reminderEnabled: true, notificationsAsked: true });
  };

  const toggleFriendReminder = async (on: boolean) => {
    if (!on) {
      s.update({ friendReminder: false });
      return;
    }
    const granted = await requestNotificationPermission();
    setPermissionDenied(!granted);
    if (granted) s.update({ friendReminder: true, notificationsAsked: true });
  };

  // Opt-in (FR-101, BJ-241): the push token reaches the server only after the player turns it on.
  const toggleInvitePush = async (on: boolean) => {
    setPushNote(null);
    if (!on) {
      if (await disableInvitePush()) s.update({ invitePush: false });
      else setPushNote(t('settings.invitePushFailed'));
      return;
    }
    const result = await enableInvitePush(s.language);
    if (result === 'ok') {
      s.update({ invitePush: true, notificationsAsked: true });
      return;
    }
    setPushNote(
      result === 'denied'
        ? t('settings.notificationsOff')
        : result === 'unavailable'
          ? t('settings.invitePushUnavailable')
          : t('settings.invitePushFailed'),
    );
  };

  const chatOptions: { value: ChatDefault; label: string }[] = [
    { value: 'off', label: t('settings.chatOff') },
    { value: 'phrases', label: t('settings.chatPhrases') },
  ];
  const freeAllowed = !under13 && freeChat;
  if (freeAllowed) chatOptions.push({ value: 'free', label: t('settings.chatFree') });
  const chatValue: ChatDefault =
    !freeAllowed && s.chatDefault === 'free' ? 'phrases' : s.chatDefault;

  return (
    <Screen
      header={<TopBar title={t('settings.title')} onBack={onBack} backLabel={t('a11y.back')} />}
    >
      {onOpenHowToPlay ? <ListRow label={t('about.howToPlay')} onPress={onOpenHowToPlay} /> : null}
      <SectionHeader title={t('settings.sectionProfile')} />
      <ListRow
        label={t('settings.profile')}
        onPress={onEditProfile ?? (() => undefined)}
        disabled={!onEditProfile}
      />
      <ProBadgeToggle />
      {googleLinking ? <GoogleAccountSection /> : null}

      <SectionHeader title={t('settings.sectionData')} />
      <ListRow
        label={t('settings.export')}
        onPress={onExport ?? (() => undefined)}
        disabled={!onExport}
      />
      <ListRow
        label={t('settings.delete')}
        tone="danger"
        accessibilityHint={t('settings.deleteHint')}
        onPress={onDelete ?? (() => undefined)}
        disabled={!onDelete}
      />

      <SectionHeader title={t('settings.sectionGame')} />
      {/* The menus' language (BJ-351); the game country is a separate choice (OQ-70). */}
      <SegmentedControl<Language>
        label={t('settings.language')}
        value={s.language}
        onChange={s.setLanguage}
        options={languages.map((value) => ({
          value,
          label: languageMeta(value).name,
          icon: languageMeta(value).flag,
        }))}
      />
      <SegmentedControl<GameLanguage>
        label={t('settings.country')}
        value={s.gameLanguage}
        onChange={switchCountry}
        options={countries.map(({ code: value }) => ({
          value,
          label: `${COUNTRY_FLAGS[value]} ${countryName(value)}`,
        }))}
      />
      <Text variant="caption" color="textMuted">
        {t('settings.countryHelp')}
      </Text>
      <ToggleRow
        label={t('settings.sound')}
        value={s.sound}
        onChange={(sound) => s.update({ sound })}
      />
      <ToggleRow
        label={t('settings.music')}
        value={s.music}
        onChange={(music) => s.update({ music })}
      />
      <ToggleRow
        label={t('settings.haptics')}
        value={s.haptics}
        onChange={(haptics) => {
          s.update({ haptics });
          // A short pulse confirms that vibration is on (BJ-333).
          if (haptics) void haptic('tap');
        }}
      />
      <ToggleRow
        label={t('settings.reduceMotion')}
        help={s.reduceMotion === null ? t('settings.reduceMotionHelp') : undefined}
        value={reducedMotion}
        onChange={(reduceMotion) => s.update({ reduceMotion })}
      />
      <SegmentedControl<ThemePreference>
        label={t('settings.theme')}
        value={s.theme}
        onChange={s.setTheme}
        options={[
          { value: 'system', label: t('settings.themeAuto') },
          { value: 'light', label: t('settings.themeLight') },
          { value: 'dark', label: t('settings.themeDark') },
        ]}
      />
      <SegmentedControl<AnswerLayout>
        label={t('settings.answerLayout')}
        value={s.answerLayout}
        onChange={(answerLayout) => s.update({ answerLayout })}
        options={[
          { value: 'list', label: t('settings.answerLayoutList') },
          { value: 'cards', label: t('settings.answerLayoutCards') },
        ]}
      />
      <Text variant="caption" color="textMuted">
        {t('settings.answerLayoutHelp')}
      </Text>
      <SegmentedControl<ChatDefault>
        label={t('settings.chatDefault')}
        value={chatValue}
        onChange={(chatDefault) => s.update({ chatDefault })}
        options={chatOptions}
      />
      {under13 ? (
        <Text variant="caption" color="textMuted">
          {t('settings.under13')}
        </Text>
      ) : null}

      <SectionHeader title={t('settings.sectionReminders')} />
      <ToggleRow
        label={t('settings.dailyReminder')}
        value={s.reminderEnabled}
        onChange={(on) => void toggleReminder(on)}
      />
      <Text variant="caption" color="textMuted">
        {t('settings.dailyReminderHelp')}
      </Text>
      {permissionDenied ? (
        <>
          <Text variant="caption" color="textMuted" accessibilityLiveRegion="polite">
            {t('settings.notificationsOff')}
          </Text>
          <ListRow
            label={t('settings.openPhoneSettings')}
            role="link"
            trailing="external"
            onPress={() => void Linking.openSettings()}
          />
        </>
      ) : null}
      <ListRow
        label={t('settings.reminderTime')}
        value={s.reminderTime}
        accessibilityLabel={t('settings.reminderTimeA11y', { time: s.reminderTime })}
        onPress={() => setTimeOpen(true)}
        disabled={!s.reminderEnabled}
      />
      <ToggleRow
        label={t('settings.friendReminder')}
        value={s.friendReminder}
        onChange={(on) => void toggleFriendReminder(on)}
      />
      <Text variant="caption" color="textMuted">
        {t('settings.friendReminderHelp')}
      </Text>
      <ToggleRow
        label={t('settings.invitePush')}
        value={s.invitePush}
        onChange={(on) => void toggleInvitePush(on)}
      />
      <Text variant="caption" color="textMuted">
        {t('settings.invitePushHelp')}
      </Text>
      {pushNote ? (
        <Text variant="caption" color="textMuted" accessibilityLiveRegion="polite">
          {pushNote}
        </Text>
      ) : null}

      <SectionHeader title={t('settings.sectionPrivacy')} />
      {adult ? (
        <ToggleRow
          label={t('settings.analytics')}
          help={t('settings.analyticsHelp')}
          value={s.analyticsConsent === true}
          onChange={(analyticsConsent) => s.update({ analyticsConsent })}
        />
      ) : (
        // BJ-399: never on under 13; the server stores false whatever is sent.
        <Text variant="caption" color="textMuted" testID="analytics-under13">
          {t('settings.analyticsUnder13')}
        </Text>
      )}
      <ToggleRow
        label={t('settings.friendsLeaderboard')}
        help={t('settings.friendsLeaderboardHelp')}
        value={s.friendsLeaderboard}
        onChange={(friendsLeaderboard) => s.update({ friendsLeaderboard })}
      />
      <ListRow label={t('settings.blockedPlayers')} onPress={onOpenBlocked} />
      <ListRow label={t('settings.about')} onPress={onOpenAbout} />
      <ListRow
        label={t('about.contact', { email: contactEmail })}
        accessibilityLabel={t('about.contactA11y', { email: contactEmail })}
        onPress={() => void openExternal(`mailto:${contactEmail}`)}
      />

      {timeOpen ? (
        <ReminderTimeDialog
          visible
          value={s.reminderTime}
          onClose={() => setTimeOpen(false)}
          onSave={(reminderTime) => {
            s.update({ reminderTime });
            setTimeOpen(false);
          }}
        />
      ) : null}
    </Screen>
  );
}
