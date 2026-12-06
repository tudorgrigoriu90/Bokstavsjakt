import { getAvatar } from '@bokstavsjakt/content';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { toApiError, type ApiErrorCode } from '@/api/errors';
import { getExtendedStats, type ExtendedStats } from '@/api/stats';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Ornament } from '@/components/Ornament';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { TopBar } from '@/components/TopBar';
import { errorMessage, useT } from '@/i18n';
import { DownloadAppLink } from '@/pro/DownloadApp';
import { canShowUpsell, purchasesAvailable } from '@/pro/upsell';
import { useConnectivity } from '@/stores/connectivity';
import { useTheme } from '@/theme/useTheme';

export interface ExtendedStatsScreenProps {
  onBack: () => void;
  /** "Läs mer" in the teaser for players without Pro. */
  onOpenStore: () => void;
}

function Section({
  title,
  empty,
  children,
}: {
  title: string;
  empty: boolean;
  children: ReactNode;
}) {
  const t = useT();
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="h3" accessibilityRole="header">
        {title}
      </Text>
      {empty ? <Text color="textMuted">{t('extendedStats.sectionEmpty')}</Text> : children}
    </View>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  const { spacing } = useTheme();
  return (
    <Card accessibilityLabel={label}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        {children}
      </View>
    </Card>
  );
}

function Stats({ stats }: { stats: ExtendedStats }) {
  const t = useT();
  const { spacing } = useTheme();
  const { categories, rarestAnswers, headToHead } = stats;
  if (categories.length + rarestAnswers.length + headToHead.length === 0) {
    return (
      <View style={{ alignItems: 'center', gap: spacing.md }}>
        <Ornament />
        <Text center>{t('extendedStats.empty')}</Text>
      </View>
    );
  }
  return (
    <View style={{ gap: spacing.lg }}>
      <Section title={t('extendedStats.categories')} empty={categories.length === 0}>
        {categories.map((c) => {
          const params = {
            name: c.name,
            percent: Math.round(c.rate * 100),
            valid: c.valid,
            count: c.rounds,
          };
          return (
            <Row key={c.categoryId} label={t('extendedStats.categoryA11y', params)}>
              <View style={{ flex: 1 }}>
                <Text variant="bodyBold">{c.name}</Text>
                <Text variant="caption" color="textMuted">
                  {t('extendedStats.categoryRounds', params)}
                </Text>
              </View>
              <Text variant="h3">{t('extendedStats.rate', params)}</Text>
            </Row>
          );
        })}
      </Section>
      <Section title={t('extendedStats.rarest')} empty={rarestAnswers.length === 0}>
        {rarestAnswers.map((a) => {
          const params = {
            text: a.text,
            category: a.category,
            letter: a.letter,
            count: a.seenCount,
          };
          return (
            <Row key={`${a.categoryId}:${a.text}`} label={t('extendedStats.rarestA11y', params)}>
              <View style={{ flex: 1 }}>
                <Text variant="bodyBold">{a.text}</Text>
                <Text variant="caption" color="textMuted">
                  {t('extendedStats.rarestMeta', params)}
                </Text>
              </View>
            </Row>
          );
        })}
      </Section>
      <Section title={t('extendedStats.headToHead')} empty={headToHead.length === 0}>
        {headToHead.map((h) => {
          const params = {
            name: h.nickname,
            count: h.games,
            wins: h.wins,
            losses: h.losses,
            draws: h.draws,
          };
          return (
            <Row key={h.userId} label={t('extendedStats.headToHeadA11y', params)}>
              <Avatar
                svg={getAvatar(h.avatar)?.svg ?? null}
                name={h.nickname}
                accessibilityLabel={h.nickname}
              />
              <View style={{ flex: 1 }}>
                <Text variant="bodyBold">{h.nickname}</Text>
                <Text variant="caption" color="textMuted">
                  {t('extendedStats.games', params)}
                </Text>
              </View>
              <Text variant="bodyBold">{t('extendedStats.record', params)}</Text>
            </Row>
          );
        })}
      </Section>
    </View>
  );
}

/**
 * A calm note for players without Pro (FR-124): the fact always, the Pro sentence and "Läs mer"
 * only where `canShowUpsell` allows (the profile area does). The browser game links to the app.
 */
function Teaser({ onOpenStore }: { onOpenStore: () => void }) {
  const t = useT();
  const { spacing } = useTheme();
  let pitch: ReactNode;
  if (!canShowUpsell({ screen: 'profile' })) pitch = null;
  else if (purchasesAvailable())
    pitch = (
      <>
        <Text center color="textMuted">
          {t('extendedStats.teaser')}
        </Text>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('upsell.readMore')}
          onPress={onOpenStore}
          hitSlop={12}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text color="link" style={{ textDecorationLine: 'underline' }}>
            {t('upsell.readMore')}
          </Text>
        </Pressable>
      </>
    );
  else
    pitch = (
      <>
        <Text center color="textMuted">
          {t('upsell.web')}
        </Text>
        <DownloadAppLink />
      </>
    );
  return (
    <View style={{ alignItems: 'center', gap: spacing.md }} accessibilityLiveRegion="polite">
      <Ornament />
      <Text variant="h3" center>
        {t('extendedStats.proOnly')}
      </Text>
      {pitch}
    </View>
  );
}

/**
 * Utökad statistik (FR-131, BJ-272), reached from the profile. Every number comes from
 * `get_extended_stats`; the server decides who has Pro (`pro_required` shows the teaser).
 */
export function ExtendedStatsScreen({ onBack, onOpenStore }: ExtendedStatsScreenProps) {
  const t = useT();
  const { spacing } = useTheme();
  const online = useConnectivity((s) => s.online);
  const [stats, setStats] = useState<ExtendedStats | null>(null);
  const [error, setError] = useState<ApiErrorCode | null>(null);

  const fetchStats = useCallback(() => {
    getExtendedStats().then(setStats, (err: unknown) => setError(toApiError(err).code));
  }, []);

  useEffect(() => {
    if (online) fetchStats();
  }, [online, fetchStats]);

  let body;
  if (stats) {
    body = <Stats stats={stats} />;
  } else if (error === 'pro_required') {
    body = <Teaser onOpenStore={onOpenStore} />;
  } else if (error || !online) {
    body = (
      <View style={{ gap: spacing.sm }}>
        <Text accessibilityLiveRegion="polite">{errorMessage(t, error ?? 'network')}</Text>
        {online ? (
          <Button
            variant="secondary"
            label={t('common.retry')}
            onPress={() => {
              setError(null);
              fetchStats();
            }}
          />
        ) : null}
      </View>
    );
  } else {
    body = <ActivityIndicator accessibilityLabel={t('common.loading')} />;
  }

  return (
    <Screen
      header={
        <TopBar title={t('extendedStats.title')} onBack={onBack} backLabel={t('a11y.back')} />
      }
    >
      {body}
    </Screen>
  );
}
