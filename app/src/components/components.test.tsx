import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import { resetStores, setTheme } from '../../test/utils';
import { lightColors, darkColors } from '../theme/tokens';
import { Avatar } from './Avatar';
import { Badge } from './Badge';
import { Button } from './Button';
import { Card } from './Card';
import { LetterTile } from './LetterTile';
import { Screen } from './Screen';
import { Text } from './Text';
import { TextField } from './TextField';
import { showToast, TOAST_MS, ToastHost, useToasts } from './Toast';
import { TopBar } from './TopBar';

const flat = (style: unknown): ViewStyle => StyleSheet.flatten(style as ViewStyle) ?? {};

afterEach(() => {
  resetStores();
  useToasts.setState({ current: null });
});

describe('Button', () => {
  it('is an accessible button with a ≥ 48 dp face, Tjära outline and hard offset shadow', async () => {
    const onPress = jest.fn();
    await render(<Button label="Skapa rum" onPress={onPress} testID="b" />);
    const button = screen.getByRole('button', { name: 'Skapa rum' });
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
    const shadow = flat(screen.getByTestId('b-shadow').props.style);
    expect(shadow.backgroundColor).toBe(lightColors.shadow);
    expect(shadow.transform).toEqual([{ translateX: 4 }, { translateY: 4 }]);
    const face = flat(screen.getByTestId('b-face').props.style);
    expect(face.minHeight).toBeGreaterThanOrEqual(48);
    expect(face.borderColor).toBe(lightColors.outline);
    expect(face.borderWidth).toBeGreaterThanOrEqual(2);
    expect(face.borderWidth).toBeLessThanOrEqual(3);
    expect(face.borderRadius).toBeGreaterThanOrEqual(8);
    expect(face.borderRadius).toBeLessThanOrEqual(10);
  });

  it('does not fire when disabled or loading, and reports state', async () => {
    const onPress = jest.fn();
    const { rerender } = await render(<Button label="Starta" onPress={onPress} disabled />);
    await fireEvent.press(screen.getByRole('button', { name: 'Starta' }));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Starta' })).toBeDisabled();
    await rerender(<Button label="Starta" onPress={onPress} loading />);
    expect(screen.getByRole('button', { name: 'Starta' })).toBeBusy();
  });

  it.each(['secondary', 'tertiary', 'danger'] as const)(
    'renders the %s variant',
    async (variant) => {
      await render(
        <Button
          label="X"
          variant={variant}
          onPress={jest.fn()}
          accessibilityLabel="Etikett"
          accessibilityHint="Tips"
        />,
      );
      expect(screen.getByRole('button', { name: 'Etikett' })).toBeOnTheScreen();
    },
  );

  it('pushes the face into the shadow while pressed', async () => {
    await render(<Button label="Tryck" onPress={jest.fn()} testID="t" />);
    const button = screen.getByRole('button', { name: 'Tryck' });
    await fireEvent(button, 'pressIn');
    const face = flat(screen.getByTestId('t-face').props.style);
    expect(face.transform).toEqual([{ translateX: 3 }, { translateY: 3 }]);
    await fireEvent(button, 'pressOut');
    expect(flat(screen.getByTestId('t-face').props.style).transform).toEqual([
      { translateX: 0 },
      { translateY: 0 },
    ]);
  });
});

describe('LetterTile', () => {
  it('is a Dalaröd disc with a wheat ring and a label', async () => {
    await render(<LetterTile letter="Ö" accessibilityLabel="Bokstaven Ö" testID="t" />);
    const tile = screen.getByRole('image', { name: 'Bokstaven Ö' });
    expect(flat(tile.props.style).backgroundColor).toBe(lightColors.accent);
    expect(screen.getByText('Ö')).toBeOnTheScreen();
    const disc = flat(screen.getByText('Ö').parent?.props.style);
    expect(disc.backgroundColor).toBe(lightColors.primary);
  });
});

describe('TopBar', () => {
  it('shows a header, a back button and the wheat stripe', async () => {
    const onBack = jest.fn();
    await render(<TopBar title="Skapa rum" onBack={onBack} backLabel="Tillbaka" />);
    expect(screen.getByRole('header', { name: 'Skapa rum' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(onBack).toHaveBeenCalled();
    expect(flat(screen.getByTestId('topbar-stripe').props.style).backgroundColor).toBe(
      lightColors.accent,
    );
  });

  it('has no back button without onBack', async () => {
    await render(<TopBar title="Hem" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('TextField', () => {
  it('is labelled, shows hints and errors and highlights focus', async () => {
    const onFocus = jest.fn();
    const onBlur = jest.fn();
    const onChangeText = jest.fn();
    const { rerender } = await render(
      <TextField
        label="Smeknamn"
        hint="2–16 tecken"
        onFocus={onFocus}
        onBlur={onBlur}
        onChangeText={onChangeText}
      />,
    );
    const input = screen.getByLabelText('Smeknamn');
    expect(screen.getByText('2–16 tecken')).toBeOnTheScreen();
    await fireEvent(input, 'focus');
    expect(onFocus).toHaveBeenCalled();
    expect(flat(screen.getByLabelText('Smeknamn').props.style).borderColor).toBe(
      lightColors.primary,
    );
    await fireEvent.changeText(input, 'Åsa');
    expect(onChangeText).toHaveBeenCalledWith('Åsa');
    await fireEvent(input, 'blur');
    expect(onBlur).toHaveBeenCalled();
    await rerender(<TextField label="Smeknamn" error="För kort" />);
    expect(screen.getByText('För kort')).toBeOnTheScreen();
    expect(flat(screen.getByLabelText('Smeknamn').props.style).borderColor).toBe(
      lightColors.dangerText,
    );
  });

  it('works without focus handlers and can be read-only', async () => {
    await render(<TextField label="Kod" editable={false} />);
    const input = screen.getByLabelText('Kod');
    await fireEvent(input, 'focus');
    await fireEvent(input, 'blur');
    expect(input.props.editable).toBe(false);
  });
});

describe('Card', () => {
  it('is a button when pressable, with selected state', async () => {
    const onPress = jest.fn();
    await render(
      <Card onPress={onPress} accessibilityLabel="Stad" selected>
        <Text>Stad</Text>
      </Card>,
    );
    const card = screen.getByRole('button', { name: 'Stad' });
    expect(card).toBeSelected();
    await fireEvent.press(card);
    expect(onPress).toHaveBeenCalled();
  });

  it('is a static summary otherwise', async () => {
    await render(
      <Card accessibilityLabel="Inställningar">
        <Text>Innehåll</Text>
      </Card>,
    );
    expect(screen.getByRole('summary', { name: 'Inställningar' })).toBeOnTheScreen();
    await render(
      <Card onPress={jest.fn()}>
        <Text>Ingen etikett</Text>
      </Card>,
    );
    await render(
      <Card>
        <Text>Ren</Text>
      </Card>,
    );
    expect(screen.getByText('Ren')).toBeOnTheScreen();
  });
});

describe('Badge', () => {
  it.each(['success', 'danger', 'accent', 'neutral', 'info'] as const)(
    'renders %s',
    async (tone) => {
      await render(<Badge label="Känt ord" icon="✓" tone={tone} />);
      expect(screen.getByLabelText('Känt ord')).toBeOnTheScreen();
    },
  );

  it('uses a custom label and no icon', async () => {
    await render(<Badge label="×3" accessibilityLabel="Tre spelare" />);
    expect(screen.getByLabelText('Tre spelare')).toBeOnTheScreen();
  });
});

describe('Avatar', () => {
  it('renders SVG markup', async () => {
    await render(
      <Avatar
        svg='<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="5"/></svg>'
        name="Alex"
        accessibilityLabel="Alex avatar"
      />,
    );
    expect(screen.getByRole('image', { name: 'Alex avatar' })).toBeOnTheScreen();
  });

  it('falls back to the initial', async () => {
    await render(<Avatar name=" östen" accessibilityLabel="Östen" />);
    expect(screen.getByText('Ö')).toBeOnTheScreen();
  });
});

describe('Screen', () => {
  it('renders header, scroll content and footer on the theme background', async () => {
    await render(
      <Screen
        header={<TopBar title="Rum" />}
        footer={<Button label="Starta" onPress={jest.fn()} />}
        testID="s"
      >
        <Text>Innehåll</Text>
      </Screen>,
    );
    expect(screen.getByText('Innehåll')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Starta' })).toBeOnTheScreen();
    expect(flat(screen.getByTestId('s').props.style).backgroundColor).toBe(lightColors.background);
  });

  it('supports non-scrolling content and the dark theme', async () => {
    setTheme('dark');
    await render(
      <Screen scroll={false} testID="s">
        <Text>Lista</Text>
      </Screen>,
    );
    expect(flat(screen.getByTestId('s').props.style).backgroundColor).toBe(darkColors.background);
  });
});

describe('Text', () => {
  it.each(['display', 'title', 'heading', 'body', 'bodyBold', 'label', 'caption'] as const)(
    'renders %s and caps font scaling at 200 %%',
    async (variant) => {
      await render(
        <Text variant={variant} center>
          Hej
        </Text>,
      );
      expect(screen.getByText('Hej').props.maxFontSizeMultiplier).toBe(2);
    },
  );
});

describe('Toast', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each(['info', 'success', 'error'] as const)(
    'shows a %s alert and auto-dismisses',
    async (tone) => {
      await render(<ToastHost />);
      expect(screen.queryByRole('alert')).toBeNull();
      await act(() => showToast('Sparat', tone));
      expect(screen.getByRole('alert', { name: 'Sparat' })).toBeOnTheScreen();
      await act(() => jest.advanceTimersByTime(TOAST_MS));
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );

  it('dismisses on tap and defaults to info', async () => {
    await render(<ToastHost />);
    await act(() => showToast('Hej'));
    await fireEvent.press(screen.getByRole('alert'));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
