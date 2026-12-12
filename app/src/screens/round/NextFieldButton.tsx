import { Button } from '@/components/Button';
import { useT } from '@/i18n';

export interface NextFieldButtonProps {
  disabled: boolean;
  onPress: () => void;
}

/** "Nästa fält" next to STOPP / Klar (BJ-451): jumps to the next empty answer in a race. */
export function NextFieldButton({ disabled, onPress }: NextFieldButtonProps) {
  const t = useT();
  return (
    <Button
      variant="secondary"
      label={t('answering.nextField')}
      accessibilityHint={t('answering.nextFieldHint')}
      onPress={onPress}
      disabled={disabled}
      testID="next-field"
      style={{ flex: 1 }}
    />
  );
}
