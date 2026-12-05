import { useState } from 'react';
import { Share, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Text } from '../../components/Text';
import { getAppInfo } from '../../config/appInfo';
import { useT } from '../../i18n';
import { lightColors } from '../../theme/tokens';
import { useTheme } from '../../theme/useTheme';

/** A QR code stays black on white in both themes so every camera reads it (quiet zone incl.). */
const QR_LIGHT = lightColors.onPrimary;
const QR_DARK = lightColors.scrim;

export interface InviteCardProps {
  code: string;
  /** Alone in the room: the share button is promoted to the primary look. */
  alone: boolean;
}

/**
 * Room code, QR code (the https invite link, 240 dp on white with a quiet zone) and the system
 * share sheet with the link (FR-011, FR-022, docs/design/06).
 */
export function InviteCard({ code, alone }: InviteCardProps) {
  const t = useT();
  const { spacing, fonts, fontSize } = useTheme();
  const [showQr, setShowQr] = useState(false);
  const url = getAppInfo().inviteUrl(code);

  const share = () =>
    void Share.share({ message: t('lobby.shareMessage', { code, url }) }).catch(() => undefined);

  return (
    <Card>
      <View style={{ gap: spacing.sm }}>
        <Text
          accessibilityLabel={t('lobby.codeA11y', { code: [...code].join(' ') })}
          style={{ fontFamily: fonts.heading, fontSize: fontSize.h1, letterSpacing: 4 }}
          selectable
        >
          {code}
        </Text>
        <Text color="textMuted">{t('lobby.shareHint')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <Button
            variant="tertiary"
            label={showQr ? t('lobby.hideQr') : t('lobby.qr')}
            onPress={() => setShowQr((v) => !v)}
            style={{ flex: 1 }}
          />
          <Button
            variant={alone ? 'secondary' : 'tertiary'}
            label={t('lobby.share')}
            onPress={share}
            style={{ flex: 1 }}
          />
        </View>
        {showQr ? (
          <View
            testID="room-qr"
            accessible
            accessibilityRole="image"
            accessibilityLabel={t('lobby.qrA11y', { code })}
            style={{ alignSelf: 'center', backgroundColor: QR_LIGHT, padding: spacing.md }}
          >
            <QRCode value={url} size={240} color={QR_DARK} backgroundColor={QR_LIGHT} ecl="M" />
          </View>
        ) : null}
      </View>
    </Card>
  );
}
