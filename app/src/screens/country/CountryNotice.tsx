import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, Pressable, View } from 'react-native';

import { Kubi } from '@/components/Kubi';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useTheme } from '@/theme/useTheme';

import type { GameLanguage } from '@/countries';

import { COUNTRY_FLAGS, useCountryName, useCountryNotice } from './country';

/** How long the notice stays up before it closes by itself. */
export const COUNTRY_NOTICE_MS = 2600;

/**
 * The game-country notice (BJ-358): Kubi spins in beside the new country's waving flag and says, in the
 * UI language, "Nu spelar du i Rumänien!" / "Acum joci în România!". Tap anywhere to close; it
 * closes by itself after 2.6 s. With reduced motion (NFR-ACC-4) it only fades in.
 */
export function CountryNoticeHost() {
  const shown = useCountryNotice((s) => s.shown);
  const id = useCountryNotice((s) => s.id);
  const dismiss = useCountryNotice((s) => s.dismiss);
  if (shown === null) return null;
  return <Notice key={id} lang={shown} onDismiss={dismiss} />;
}

function Notice({ lang, onDismiss }: { lang: GameLanguage; onDismiss: () => void }) {
  const t = useT();
  const { colors, spacing, radius } = useTheme();
  const reduced = useReducedMotion();
  const [enter] = useState(() => new Animated.Value(0));
  const [wave] = useState(() => new Animated.Value(0));
  const countryName = useCountryName();
  const message = t('country.nowPlaying', { country: countryName(lang) });

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(message);
    const timer = setTimeout(onDismiss, COUNTRY_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [message, onDismiss]);

  useEffect(() => {
    const anim = reduced
      ? Animated.timing(enter, { toValue: 1, duration: 150, useNativeDriver: true })
      : Animated.parallel([
          Animated.spring(enter, { toValue: 1, friction: 5, useNativeDriver: true }),
          Animated.loop(
            Animated.sequence([
              Animated.timing(wave, {
                toValue: 1,
                duration: 260,
                easing: Easing.inOut(Easing.quad),
                useNativeDriver: true,
              }),
              Animated.timing(wave, {
                toValue: -1,
                duration: 260,
                easing: Easing.inOut(Easing.quad),
                useNativeDriver: true,
              }),
            ]),
            { iterations: 3 },
          ),
        ]);
    anim.start();
    return () => anim.stop();
  }, [reduced, enter, wave]);

  const hop = reduced
    ? []
    : [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [80, 0] }) }];
  const tilt = wave.interpolate({ inputRange: [-1, 1], outputRange: ['-14deg', '14deg'] });
  // Kubi spins in and stops facing the player, next to the flag.
  const spin = enter.interpolate({ inputRange: [0, 1], outputRange: ['-360deg', '0deg'] });

  return (
    <Modal transparent visible animationType="none" onRequestClose={onDismiss}>
      <Pressable
        testID="country-notice"
        accessibilityRole="alert"
        accessibilityLabel={message}
        accessibilityHint={t('country.noticeHint')}
        onPress={onDismiss}
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.scrim,
          padding: spacing.lg,
        }}
      >
        <Animated.View
          style={{
            opacity: enter,
            transform: hop,
            alignItems: 'center',
            gap: spacing.md,
            padding: spacing.xl,
            borderRadius: radius.lg,
            backgroundColor: colors.surface,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
            <Animated.View
              testID="country-notice-kubi"
              style={{ transform: [{ rotate: reduced ? '0deg' : spin }] }}
            >
              <Kubi pose="wink" size={112} />
            </Animated.View>
            <Animated.View
              testID="country-notice-flag"
              importantForAccessibility="no-hide-descendants"
              accessibilityElementsHidden
              style={{ transform: [{ rotate: reduced ? '0deg' : tilt }], marginLeft: -12 }}
            >
              <Text variant="display">{COUNTRY_FLAGS[lang]}</Text>
            </Animated.View>
          </View>
          <Text variant="h2" center>
            {message}
          </Text>
          <Text color="textMuted" center>
            {t('country.noticeBody')}
          </Text>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}
