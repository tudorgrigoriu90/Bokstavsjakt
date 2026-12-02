import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet, type ViewStyle } from 'react-native';

import { resetStores, setTheme } from '../../test/utils';
import { darkColors, lightColors } from '../theme/tokens';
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
  jest.restoreAllMocks();
  resetStores();
  useToasts.setState({ current: null });
});

describe('Button', () => {
  it('is an accessible 56 dp button with a thick Tjära outline and a hard 4/4 shadow', async () => {
    const onPress = jest.fn();
    await render(<Button label="Skapa rum" onPress={onPress} testID="b" />);
    const button = screen.getByRole('button', { name: 'Skapa rum' });
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
    const shadow = flat(screen.getByTestId('b-shadow').props.style);
    expect(shadow.backgroundColor).toBe(lightColors.shadow);
    expect(shadow.transform).toEqual([{ translateX: 4 }, { translateY: 4 }]);
    const face = flat(screen.getByTestId('b-face').props.style);
    expect(face.minHeight).toBe(56);
    expect(face.borderColor).toBe(lightColors.outline);
    expect(face.borderWidth).toBe(3);
    expect(face.borderRadius).toBe(10);
    expect(face.backgroundColor).toBe(lightColors.primary);
  });

  it('presses into the paper: the face moves 4/4 and the shadow disappears', async () => {
    await render(<Button label="Tryck" onPress={jest.fn()} testID="t" />);
    const button = screen.getByRole('button', { name: 'Tryck' });
    await fireEvent(button, 'pressIn');
    expect(flat(screen.getByTestId('t-face').props.style).transform).toEqual([
      { translateX: 4 },
      { translateY: 4 },
    ]);
    expect(screen.queryByTestId('t-shadow')).toBeNull();
    await fireEvent(button, 'pressOut');
    expect(screen.getByTestId('t-shadow')).toBeOnTheScreen();
  });

  it('darkens instead of moving with reduced motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(<Button label="Tryck" onPress={jest.fn()} testID="t" />);
    await fireEvent(screen.getByRole('button', { name: 'Tryck' }), 'pressIn');
    expect(screen.getByTestId('t-darken')).toBeOnTheScreen();
    expect(flat(screen.getByTestId('t-face').props.style).transform).toEqual([
      { translateX: 0 },
      { translateY: 0 },
    ]);
  });

  it('does not fire when disabled or loading, and reports state', async () => {
    const onPress = jest.fn();
    const { rerender } = await render(
      <Button label="Starta" onPress={onPress} disabled testID="d" />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Starta' }));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Starta' })).toBeDisabled();
    expect(flat(screen.getByTestId('d-face').props.style).backgroundColor).toBe(
      lightColors.disabledBg,
    );
    expect(screen.queryByTestId('d-shadow')).toBeNull();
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

  it('renders a link', async () => {
    await render(<Button label="Läs mer" variant="link" onPress={jest.fn()} testID="l" />);
    expect(screen.getByRole('link', { name: 'Läs mer' })).toBeOnTheScreen();
    await fireEvent(screen.getByRole('link'), 'pressIn');
    expect(screen.queryByTestId('l-darken')).toBeNull();
  });
});

describe('LetterTile', () => {
  it('is a Dalaröd tile with a wheat ring and a label', async () => {
    await render(<LetterTile letter="Ö" accessibilityLabel="Bokstaven Ö" size="xl" testID="t" />);
    expect(screen.getByLabelText('Bokstaven Ö')).toBeOnTheScreen();
    expect(screen.getByText('Ö')).toBeOnTheScreen();
    expect(flat(screen.getByTestId('t-ring').props.style).backgroundColor).toBe(lightColors.accent);
    expect(flat(screen.getByTestId('t-tile').props.style).backgroundColor).toBe(
      lightColors.primary,
    );
  });

  it('has a small size', async () => {
    await render(<LetterTile letter="Å" accessibilityLabel="Bokstaven Å" size="sm" testID="s" />);
    expect(flat(screen.getByTestId('s-ring').props.style).width).toBe(40);
  });
});

describe('TopBar', () => {
  it('shows a header, a back button and the wheat stripe', async () => {
    const onBack = jest.fn();
    await render(<TopBar title="Skapa rum" onBack={onBack} backLabel="Tillbaka" />);
    expect(screen.getByRole('header', { name: 'Skapa rum' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(onBack).toHaveBeenCalled();
    const stripe = flat(screen.getByTestId('topbar-stripe').props.style);
    expect(stripe.backgroundColor).toBe(lightColors.accent);
    expect(stripe.height).toBe(4);
  });

  it('has no back button without onBack or when compact', async () => {
    await render(<TopBar title="Hem" />);
    expect(screen.queryByRole('button')).toBeNull();
    await render(<TopBar title="Omgång" compact onBack={jest.fn()} backLabel="Tillbaka" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('TextField', () => {
  it('is labelled, shows hints, counter and errors and highlights focus', async () => {
    const onFocus = jest.fn();
    const onBlur = jest.fn();
    const onChangeText = jest.fn();
    const { rerender } = await render(
      <TextField
        label="Smeknamn"
        hint="Minst 2 tecken."
        value="Åsa"
        maxLength={16}
        showCounter
        onFocus={onFocus}
        onBlur={onBlur}
        onChangeText={onChangeText}
      />,
    );
    const input = screen.getByLabelText('Smeknamn');
    expect(screen.getByText('Minst 2 tecken.')).toBeOnTheScreen();
    expect(screen.getByText('3/16')).toBeOnTheScreen();
    await fireEvent(input, 'focus');
    expect(onFocus).toHaveBeenCalled();
    expect(flat(screen.getByLabelText('Smeknamn').props.style).borderColor).toBe(
      lightColors.primary,
    );
    await fireEvent.changeText(input, 'Åsa B');
    expect(onChangeText).toHaveBeenCalledWith('Åsa B');
    await fireEvent(input, 'blur');
    expect(onBlur).toHaveBeenCalled();
    await rerender(<TextField label="Smeknamn" error="För kort" showCounter />);
    expect(screen.getByText(/För kort/)).toBeOnTheScreen();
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
  it('is a button when pressable, with selected and pressed state', async () => {
    const onPress = jest.fn();
    await render(
      <Card onPress={onPress} accessibilityLabel="Stad" selected raised testID="c">
        <Text>Stad</Text>
      </Card>,
    );
    const card = screen.getByRole('button', { name: 'Stad' });
    expect(card).toBeSelected();
    await fireEvent(card, 'pressIn');
    expect(flat(screen.getByTestId('c').props.style).backgroundColor).toBe(lightColors.surfaceAlt);
    await fireEvent(card, 'pressOut');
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
        <Text>Ren</Text>
      </Card>,
    );
    expect(screen.getByText('Ren')).toBeOnTheScreen();
  });
});

describe('Badge', () => {
  it.each(['known', 'count', 'host', 'pro', 'invalid', 'reported', 'override'] as const)(
    'renders %s',
    async (variant) => {
      await render(<Badge label="Känt ord" variant={variant} />);
      expect(screen.getByLabelText('Känt ord')).toBeOnTheScreen();
    },
  );

  it('uses a custom label', async () => {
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
  it.each(['display', 'h1', 'h2', 'h3', 'body', 'bodyBold', 'label', 'caption'] as const)(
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

describe('Toast (snackbar)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each(['info', 'success', 'error'] as const)(
    'shows a %s message and auto-dismisses',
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
