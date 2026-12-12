import { isValidPassword, isValidRoomCode } from '@bokstavsjakt/game-core';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { track } from '../../analytics';
import { toApiError, type ApiErrorCode } from '../../api/errors';
import { callRpc } from '../../api/rpc';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { Screen } from '../../components/Screen';
import { Sheet } from '../../components/Sheet';
import { Text } from '../../components/Text';
import { TextField } from '../../components/TextField';
import { showToast } from '../../components/Toast';
import { TopBar } from '../../components/TopBar';
import { errorMessage, useT } from '../../i18n';
import { countryName, toGameLanguage } from '../../countries';
import { useConnectivity } from '../../stores/connectivity';
import { useRoom } from '../../stores/room';
import { useSettings } from '../../stores/settings';
import { useTheme } from '../../theme/useTheme';
import { ErrorState, type ErrorStateParams } from '../errors/ErrorState';
import { CodeInput } from './CodeInput';
import { QrScanner } from './QrScanner';

export type JoinSource = 'code' | 'link' | 'qr';

export interface JoinScreenProps {
  /** Pre-filled code (deep link, BJ-141). */
  initialCode?: string;
  /** Join right away (a link): an invalid code shows "Inget rum med den koden". */
  autoJoin?: boolean;
  /** How the code arrived, for `room_joined` (BJ-136). */
  source?: Exclude<JoinSource, 'qr'>;
  onBack: () => void;
}

/** join_room errors that replace the screen with a docs/design/19 state. */
const FULL_SCREEN: ReadonlySet<ApiErrorCode> = new Set([
  'room_full',
  'room_closed',
  'kicked',
  'blocked',
  'banned',
]);

function parseDetail(detail: string | null): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(detail ?? '');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** ErrorState params from the error detail (`maxPlayers` for room_full, `until` for kicked and banned). */
function stateParams(code: ApiErrorCode, detail: string | null, now: number): ErrorStateParams {
  const d = parseDetail(detail);
  if (code === 'room_full' && typeof d.maxPlayers === 'number') return { max: d.maxPlayers };
  if (code === 'banned' && typeof d.until === 'string') return { until: d.until };
  if (code === 'kicked' && typeof d.until === 'string') {
    const ms = Date.parse(d.until) - now;
    return Number.isNaN(ms) ? {} : { minutes: Math.max(1, Math.ceil(ms / 60_000)) };
  }
  return {};
}

/**
 * Join a room (docs/design/05, FR-022): 6-character code, QR scan or an invite link; a password
 * sheet on `password_required` / `wrong_password`; every other join error inline, as a snackbar
 * or as its full-screen state.
 */
export function JoinScreen({
  initialCode = '',
  autoJoin = false,
  source = 'code',
  onBack,
}: JoinScreenProps) {
  const t = useT();
  const { spacing } = useTheme();
  const online = useConnectivity((s) => s.online);
  const [code, setCode] = useState(() => (isValidRoomCode(initialCode) ? initialCode : ''));
  const [rejected, setRejected] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  // Password sheet (after password_required / wrong_password).
  const [pwOpen, setPwOpen] = useState(false);
  const [pwValue, setPwValue] = useState('');
  const [pwWrong, setPwWrong] = useState(false);
  const [pwVisible, setPwVisible] = useState(false);
  const [fatal, setFatal] = useState<{ code: ApiErrorCode; params: ErrorStateParams } | null>(
    autoJoin && !isValidRoomCode(initialCode) ? { code: 'room_not_found', params: {} } : null,
  );
  const sourceRef = useRef<JoinSource>(source);
  const started = useRef(false);

  async function join(roomCode: string, pw?: string) {
    setBusy(true);
    setInlineError(null);
    try {
      const snapshot = await callRpc('join_room', {
        code: roomCode,
        ...(pw !== undefined ? { password: pw } : {}),
      });
      useRoom.getState().receiveSnapshot(snapshot);
      track('room_joined', { source: sourceRef.current });
      // A country this build does not know: the room screen asks for an update (BJ-425).
      const roomLang = toGameLanguage(snapshot.room.settings.language);
      const settings = useSettings.getState();
      if (snapshot.room.state !== 'LOBBY') showToast(t('join.lateJoin'), 'info');
      else if (roomLang !== null && roomLang !== settings.gameLanguage) {
        // A room from another country (BJ-359): the lobby explains more.
        const country = countryName(roomLang, settings.language);
        showToast(t('country.joinedOther', { country }), 'info');
      }
      setPwOpen(false);
      router.replace(`/room/${snapshot.room.id}`);
    } catch (err) {
      const e = toApiError(err);
      if (e.code === 'password_required' || e.code === 'wrong_password') {
        setPwOpen(true);
        setPwValue('');
        setPwWrong(e.code === 'wrong_password');
      } else if (FULL_SCREEN.has(e.code)) {
        setPwOpen(false);
        setFatal({ code: e.code, params: stateParams(e.code, e.detail, Date.now()) });
      } else if (e.code === 'room_not_found') {
        setPwOpen(false);
        setInlineError(errorMessage(t, e.code));
      } else {
        showToast(errorMessage(t, e.code), 'error');
      }
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (autoJoin && !started.current && isValidRoomCode(initialCode)) {
      started.current = true;
      void join(initialCode);
    }
    // Runs once for a link; `join` is stable enough for this one call.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (fatal) {
    return <ErrorState code={fatal.code} params={fatal.params} />;
  }

  const pwValid = pwValue.length > 0 && isValidPassword(pwValue);
  const canJoin = online && !busy && isValidRoomCode(code);
  const submit = () => {
    if (canJoin) {
      sourceRef.current = source;
      void join(code);
    }
  };

  return (
    <>
      <Screen
        header={<TopBar title={t('join.title')} onBack={onBack} backLabel={t('a11y.back')} />}
        footer={
          <Button
            label={t('join.submit')}
            onPress={submit}
            disabled={!canJoin}
            loading={busy && !pwOpen}
          />
        }
      >
        {online ? null : <Banner text={t('home.offline')} />}
        <View style={{ gap: spacing.md }}>
          {busy && autoJoin && code === initialCode ? (
            <Text accessibilityLiveRegion="polite">{t('join.joining', { code })}</Text>
          ) : null}
          <CodeInput
            value={code}
            editable={!busy}
            error={rejected || inlineError !== null}
            onSubmit={submit}
            onChange={(next, bad) => {
              setCode(next);
              setRejected(bad);
              setInlineError(null);
            }}
          />
          {rejected ? (
            <Text testID="code-error" color="dangerText" accessibilityLiveRegion="assertive">
              {`⚠ ${t('join.codeInvalid')}` /* i18n-ignore: warning glyph */}
            </Text>
          ) : inlineError ? (
            <Text testID="code-error" color="dangerText" accessibilityLiveRegion="assertive">
              {`⚠ ${inlineError}` /* i18n-ignore: warning glyph */}
            </Text>
          ) : (
            <Text variant="caption" color="textMuted">
              {t('join.codeHelp')}
            </Text>
          )}
          {scanning ? (
            <QrScanner
              onClose={() => setScanning(false)}
              onCode={(scanned) => {
                setScanning(false);
                setCode(scanned);
                setRejected(false);
                sourceRef.current = 'qr';
                if (online) void join(scanned);
              }}
            />
          ) : (
            <Button
              variant="tertiary"
              label={t('join.scan')}
              icon={
                <Text importantForAccessibility="no">{'📷' /* i18n-ignore: camera glyph */}</Text>
              }
              onPress={() => setScanning(true)}
              disabled={busy}
            />
          )}
        </View>
      </Screen>
      <Sheet
        visible={pwOpen}
        title={t('join.password.title')}
        onDismiss={() => setPwOpen(false)}
        dismissLabel={t('common.close')}
        testID="password-sheet"
      >
        <TextField
          label={t('join.password.label')}
          value={pwValue}
          onChangeText={(value) => {
            setPwValue(value);
            setPwWrong(false);
          }}
          secureTextEntry={!pwVisible}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={12}
          error={pwWrong ? t('error.wrong_password') : null}
          onSubmitEditing={() => {
            if (pwValid) void join(code, pwValue);
          }}
          testID="join-password"
        />
        <Button
          variant="link"
          label={pwVisible ? t('createRoom.hidePassword') : t('createRoom.showPassword')}
          onPress={() => setPwVisible((v) => !v)}
        />
        <Button
          label={t('join.submit')}
          loading={busy}
          disabled={!pwValid || !online}
          onPress={() => void join(code, pwValue)}
        />
      </Sheet>
    </>
  );
}
