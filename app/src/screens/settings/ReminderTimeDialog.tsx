import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button } from '@/components/Button';
import { Dialog } from '@/components/Dialog';
import { Text } from '@/components/Text';
import { useT } from '@/i18n';
import { shiftTime } from '@/lib/time';
import { useTheme } from '@/theme/useTheme';

export interface ReminderTimeDialogProps {
  visible: boolean;
  value: string;
  onSave: (time: string) => void;
  onClose: () => void;
}

function StepButton({
  glyph,
  label,
  onPress,
}: {
  glyph: string;
  label: string;
  onPress: () => void;
}) {
  const { colors, shape, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        minWidth: shape.minTouch,
        minHeight: shape.minTouch,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: colors.outline,
        borderRadius: radius.md,
        backgroundColor: colors.surface,
      }}
    >
      <Text variant="h2" importantForAccessibility="no">
        {glyph}
      </Text>
    </Pressable>
  );
}

/**
 * Reminder time picker: hour and quarter-hour steppers (no extra date-picker dependency).
 * Mount it only while open so the draft starts from the current value each time.
 */
export function ReminderTimeDialog({ visible, value, onSave, onClose }: ReminderTimeDialogProps) {
  const t = useT();
  const { spacing } = useTheme();
  const [draft, setDraft] = useState(value);
  return (
    <Dialog
      visible={visible}
      title={t('settings.reminderTimeTitle')}
      onDismiss={onClose}
      dismissLabel={t('common.close')}
      actions={
        <>
          <Button variant="tertiary" label={t('common.cancel')} onPress={onClose} />
          <Button label={t('common.save')} onPress={() => onSave(draft)} />
        </>
      }
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: spacing.sm,
        }}
      >
        <StepButton
          glyph="−"
          label={t('settings.hourEarlier')}
          onPress={() => setDraft((d) => shiftTime(d, -60))}
        />
        <StepButton
          glyph="−"
          label={t('settings.minutesEarlier')}
          onPress={() => setDraft((d) => shiftTime(d, -15))}
        />
        <Text
          variant="display"
          accessibilityLiveRegion="polite"
          accessibilityLabel={t('settings.reminderTimeA11y', { time: draft })}
        >
          {draft}
        </Text>
        <StepButton
          glyph="+"
          label={t('settings.minutesLater')}
          onPress={() => setDraft((d) => shiftTime(d, 15))}
        />
        <StepButton
          glyph="+"
          label={t('settings.hourLater')}
          onPress={() => setDraft((d) => shiftTime(d, 60))}
        />
      </View>
    </Dialog>
  );
}
