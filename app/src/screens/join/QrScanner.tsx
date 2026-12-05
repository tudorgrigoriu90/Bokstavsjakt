import { Camera, CameraView } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Button } from '../../components/Button';
import { Text } from '../../components/Text';
import { useT } from '../../i18n';
import { codeFromInvite } from '../../lib/invite';
import { useTheme } from '../../theme/useTheme';

export interface QrScannerProps {
  /** A valid room code was read from a QR code. */
  onCode: (code: string) => void;
  /** "Skriv koden i stället". */
  onClose: () => void;
}

type Permission = 'asking' | 'granted' | 'denied';

/**
 * QR scanner for the join screen (docs/design/05, BJ-157). Asks for the camera only when opened;
 * a denied permission falls back to typing the code. Accepts only invite links / codes.
 */
export function QrScanner({ onCode, onClose }: QrScannerProps) {
  const t = useT();
  const { spacing, colors, radius } = useTheme();
  const [permission, setPermission] = useState<Permission>('asking');
  const [invalid, setInvalid] = useState(false);
  const done = useRef(false);

  useEffect(() => {
    let alive = true;
    void Camera.requestCameraPermissionsAsync().then(
      (r) => alive && setPermission(r.granted ? 'granted' : 'denied'),
      () => alive && setPermission('denied'),
    );
    return () => {
      alive = false;
    };
  }, []);

  const scanned = (data: string) => {
    if (done.current) return;
    const code = codeFromInvite(data);
    if (code) {
      done.current = true;
      onCode(code);
    } else {
      setInvalid(true);
    }
  };

  return (
    <View style={{ gap: spacing.sm }}>
      {permission === 'asking' ? (
        <ActivityIndicator color={colors.primary} accessibilityLabel={t('common.loading')} />
      ) : null}
      {permission === 'denied' ? (
        <Text color="dangerText" accessibilityLiveRegion="assertive">
          {t('join.cameraDenied')}
        </Text>
      ) : null}
      {permission === 'granted' ? (
        <>
          <Text color="textMuted">{t('join.scanHint')}</Text>
          <View
            style={{ height: 280, borderRadius: radius.md, overflow: 'hidden' }}
            accessible
            accessibilityLabel={t('join.cameraA11y')}
          >
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => scanned(data)}
            />
          </View>
          {invalid ? (
            <Text testID="qr-invalid" color="dangerText" accessibilityLiveRegion="assertive">
              {t('join.qrInvalid')}
            </Text>
          ) : null}
        </>
      ) : null}
      <Button variant="tertiary" label={t('join.typeInstead')} onPress={onClose} />
    </View>
  );
}
