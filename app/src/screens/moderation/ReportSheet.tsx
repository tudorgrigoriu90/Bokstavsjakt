import { REPORT_REASONS } from '@bokstavsjakt/protocol';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { track } from '../../analytics';
import { setBlock } from '../../api/blocks';
import { toApiError } from '../../api/errors';
import { callRpc } from '../../api/rpc';
import { Button } from '../../components/Button';
import { Sheet } from '../../components/Sheet';
import { Text } from '../../components/Text';
import { showToast } from '../../components/Toast';
import { ToggleRow } from '../../components/ToggleRow';
import { errorMessage, useT } from '../../i18n';
import { useTheme } from '../../theme/useTheme';

export type ReportReason = (typeof REPORT_REASONS)[number];

export interface ReportTarget {
  userId: string;
  nickname: string;
}

export interface ReportSheetProps {
  target: ReportTarget | null;
  roomId?: string;
  /** What is on screen about the player now (nickname, recent chat); ≤ 2000 characters. */
  snapshot?: string;
  /** Preselected reason, e.g. `chat` when opened from a chat message (still changeable). */
  initialReason?: ReportReason;
  onClose: () => void;
}

/**
 * Report dialog (docs/design/18, FR-091): one reason, an honest note about the snapshot, and an
 * optional block. The server keeps at most 20 reports a day (`rate_limited`).
 */
export function ReportSheet({
  target,
  roomId,
  snapshot,
  initialReason,
  onClose,
}: ReportSheetProps) {
  const t = useT();
  const { colors, spacing, border } = useTheme();
  const [reason, setReason] = useState<ReportReason | null>(initialReason ?? null);
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const name = target?.nickname ?? '';

  // Closing resets the form, so the next player starts from the preselected reason again.
  const close = () => {
    setReason(initialReason ?? null);
    setAlsoBlock(false);
    onClose();
  };

  async function send() {
    if (!target || !reason) return;
    setBusy(true);
    try {
      await callRpc('report_player', {
        targetId: target.userId,
        reason,
        ...(roomId ? { roomId } : {}),
        ...(snapshot ? { snapshot: snapshot.slice(0, 2000) } : {}),
      });
      track('report_sent', { reason });
      if (alsoBlock) await setBlock(target.userId, 'block');
      showToast(t('moderation.thanks'), 'success');
      close();
    } catch (err) {
      const e = toApiError(err);
      showToast(
        e.code === 'rate_limited' ? t('moderation.limit') : errorMessage(t, e.code),
        'error',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      visible={target !== null}
      title={t('moderation.reportTitle', { name })}
      onDismiss={close}
      dismissLabel={t('common.close')}
      testID="report-sheet"
    >
      <View accessibilityRole="radiogroup" accessibilityLabel={t('moderation.reportQuestion')}>
        <Text variant="bodyBold">{t('moderation.reportQuestion')}</Text>
        {REPORT_REASONS.map((r) => {
          const checked = reason === r;
          return (
            <Pressable
              key={r}
              accessibilityRole="radio"
              accessibilityLabel={t(`moderation.reason.${r}`)}
              accessibilityState={{ checked }}
              onPress={() => setReason(r)}
              style={{
                minHeight: 48,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                borderBottomWidth: border.thin,
                borderBottomColor: colors.outline,
              }}
            >
              <Text importantForAccessibility="no">
                {checked ? '◉' : '○' /* i18n-ignore: radio glyph */}
              </Text>
              <Text>{t(`moderation.reason.${r}`)}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text variant="caption" color="textMuted">
        {t('moderation.reportSnapshot', { name })}
      </Text>
      <ToggleRow
        label={t('moderation.alsoBlock', { name })}
        value={alsoBlock}
        onChange={setAlsoBlock}
      />
      <Button
        label={t('moderation.send')}
        disabled={reason === null}
        loading={busy}
        onPress={() => void send()}
      />
    </Sheet>
  );
}
