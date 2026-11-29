import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import path from 'path';
import { LightColors, DarkColors, AmoledColors, FontSize, BorderRadius, ControlHeight, Spacing, LetterSpacing } from '../src/config/theme';
import { alertButtonPalette, contrastRatio } from '../src/lib/alertButtonPalette';
import { scrimColor, SCRIM_LIGHT, SCRIM_DARK, SCRIM_AMOLED } from '../src/lib/scrim';
import { PRESS_DIM_OPACITY } from '../src/lib/pressFeedback';

/**
 * UI consistency pass (November 2026): one back button, one press feedback, one scrim, two modal button
 * heights, a readable danger button, and a design-system document that matches theme.ts.
 */
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const read = (rel: string) => readFileSync(path.join(ROOT, rel), 'utf8');
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : /\.tsx?$/.test(full) ? [full] : [];
  });
const rel = (full: string) => path.relative(SRC, full).split(path.sep).join('/');

/** End of a JSX opening tag: the first ">" outside of any {...}. */
const openingTag = (source: string, start: number) => {
  let depth = 0;
  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    else if (ch === '>' && depth === 0) return source.slice(start, i + 1);
  }
  return source.slice(start);
};

describe('Headers: one back button on every pushed screen', () => {
  it('only HeaderBackButton draws a back arrow (sheet step-back arrows excepted)', () => {
    const STEP_BACK_IN_SHEET = ['components/DepositGullakModal.tsx', 'components/PeriodRenewalModal.tsx'];
    const offenders = walk(SRC)
      .filter((f) => readFileSync(f, 'utf8').includes("lucide-react-native/icons/arrow-left'"))
      .map(rel)
      .filter((f) => f !== 'components/ui/HeaderBackButton.tsx' && !STEP_BACK_IN_SHEET.includes(f));
    expect(offenders).toEqual([]);
  });

  it('the back button is a 24px arrow with a 44dp touch area and a screen-reader label', () => {
    const src = read('src/components/ui/HeaderBackButton.tsx');
    expect(src).toContain('export const HEADER_BACK_ICON_SIZE = 24;');
    expect(src).toContain('const HIT_SLOP = 10;');
    expect(src).toContain('accessibilityLabel="Go back"');
    expect(src).toContain('activeOpacity={PRESS_DIM_OPACITY}');
  });

  // Pages with a title bar. Auth and Profile Setup show only the arrow above their own big heading.
  const PUSHED_WITH_TITLE = [
    'screens/AddEditCategoryScreen.tsx', 'screens/CategoryDetailScreen.tsx', 'screens/DateRangeScreen.tsx', 'screens/ExpenseDetailScreen.tsx',
    'screens/ExpenseFormScreen.tsx', 'screens/FaqScreen.tsx', 'screens/GullakDepositDetailScreen.tsx',
    'screens/LedgerScreen.tsx', 'screens/ManageCategoriesScreen.tsx', 'screens/NotificationsScreen.tsx',
    'screens/ProfileScreen.tsx', 'screens/ResetPasswordScreen.tsx', 'components/autolog/AutoLogUi.tsx',
  ];

  it.each(PUSHED_WITH_TITLE)('%s draws its title bar with the shared ScreenHeader', (file) => {
    const src = read(`src/${file}`);
    expect(src).toMatch(/<(Shared)?ScreenHeader\b/);
    expect(src).not.toContain('<HeaderBackButton');
  });

  it('ScreenHeader: 48dp bar, 20px bold title centred on the whole bar, announced as a heading', () => {
    const src = read('src/components/ui/ScreenHeader.tsx');
    expect(src).toContain('height: ControlHeight.standard,');
    expect(src).toContain('marginTop: Spacing.micro,');
    expect(src).toContain('marginBottom: Spacing.element,');
    expect(src).toContain('fontSize: FontSize.titleMedium,');
    expect(src).toContain('fontFamily: FontFamily.bold,');
    expect(src).toContain("textAlign: 'center',");
    expect(src).toContain('accessibilityRole="header"');
    // Symmetric inset: the title layer is inset by the same `side` on the left and the right.
    expect(src).toMatch(/left: \(inset \? Spacing\.gutter : 0\) \+ side, right: \(inset \? Spacing\.gutter : 0\) \+ side/);
    expect(src).toContain('const side = Math.max(leftSide, rightSide);');
    // Long titles shrink a little instead of being cut.
    expect(src).toContain('adjustsFontSizeToFit');
  });

  it('no screen draws its own title row any more', () => {
    for (const file of PUSHED_WITH_TITLE.filter((f) => f.startsWith('screens/'))) {
      expect(read(`src/${file}`), file).not.toMatch(/styles\.(headerTitle|headerRow)\b/);
    }
  });
});

describe('Press feedback: nothing tappable is dead to the touch', () => {
  // Raw <Pressable> without pressed / ripple / onPressIn feedback that is NOT a backdrop.
  // `file#style the tag uses` → why it has no press feedback.
  const ALLOWED: Record<string, string> = {
    'components/AnimatedCategoryDonut.tsx#styles.centerPressable': 'invisible tap area in the donut centre',
    'components/profile/PauseBudgetModal.tsx#styles.modalCard': 'dialog card that only swallows taps so the backdrop does not close it',
    'screens/ExpenseFormScreen.tsx#styles.amountContainer': 'the big amount: tapping opens the keypad, which is the feedback',
  };

  it('every raw Pressable gives feedback, is a backdrop, or is listed with a reason', () => {
    const missing: string[] = [];
    for (const file of walk(SRC).filter((f) => f.endsWith('.tsx'))) {
      const source = readFileSync(file, 'utf8');
      for (const m of source.matchAll(/<Pressable(?![\w.])/g)) {
        const tag = openingTag(source, m.index!);
        if (/pressed|android_ripple|onPressIn/.test(tag)) continue;
        if (/absoluteFill|styles\.(backdrop|modalOverlay)|accessible=\{false\}/.test(tag)) continue;
        if (Object.keys(ALLOWED).some((k) => k.startsWith(`${rel(file)}#`) && tag.includes(k.split('#')[1]))) continue;
        missing.push(`${rel(file)}:${source.slice(0, m.index).split('\n').length}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('the shared dim is 0.7', () => {
    expect(PRESS_DIM_OPACITY).toBe(0.7);
  });

  it('no PressableOpacity falls back to the harsh 0.2 default dim', () => {
    const missing: string[] = [];
    for (const file of walk(SRC).filter((f) => f.endsWith('.tsx'))) {
      if (rel(file) === 'components/ui/PressableOpacity.tsx') continue;
      const source = readFileSync(file, 'utf8');
      for (const m of source.matchAll(/<PressableOpacity(?![\w.])/g)) {
        if (!openingTag(source, m.index!).includes('activeOpacity')) {
          missing.push(`${rel(file)}:${source.slice(0, m.index).split('\n').length}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});

describe('Button heights: 48 in centered dialogs, 60 in bottom sheets and screen CTAs', () => {
  it('no button style uses an off-scale height (46 / 50 / 52)', () => {
    const offenders: string[] = [];
    for (const file of walk(SRC)) {
      if (rel(file) === 'components/KeyButton.tsx') continue; // keypad key, not a button height
      const source = readFileSync(file, 'utf8');
      for (const m of source.matchAll(/^\s*(\w*(?:Btn|Button)\w*)\s*:\s*\{([^}]*)\}/gm)) {
        if (/\bheight:\s*(46|50|52)\b/.test(m[2])) offenders.push(`${rel(file)} ${m[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('bottom-sheet footers use ControlHeight.cta', () => {
    expect(read('src/components/BudgetEditModal.tsx')).toMatch(/modalSaveBtn: \{\s*flex: 1,\s*height: ControlHeight\.cta/);
    expect(read('src/components/CadenceSwitchModal.tsx')).toMatch(/confirmBtn: \{\s*flex: 1,\s*height: ControlHeight\.cta/);
    expect(read('src/components/DepositGullakModal.styles.ts')).not.toMatch(/height: 52/);
    expect(ControlHeight.cta).toBe(60);
  });

  it('centered dialog buttons are 48dp', () => {
    expect(read('src/screens/ProfileScreen.styles.ts')).toMatch(/modalBtn: \{[^}]*height: ControlHeight\.standard/);
    expect(read('src/components/CustomDatePickerModal.tsx')).toContain('<AppButton label="Done"');
    expect(ControlHeight.standard).toBe(48);
  });
});

describe('Danger button is readable in every theme', () => {
  it('AppButton danger uses the alert dialog palette (>= 4.5:1 in Light, Dark and AMOLED)', () => {
    expect(read('src/components/ui/AppButton.tsx')).toContain("alertButtonPalette('destructive', colors, isAmoled)");
    for (const [colors, amoled] of [[LightColors, false], [DarkColors, false], [AmoledColors, true]] as const) {
      const p = alertButtonPalette('destructive', colors, amoled);
      expect(contrastRatio(p.background, p.text)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('Scrim: every popup dims the screen the same way', () => {
  it('one value per theme', () => {
    expect(scrimColor(false, false)).toBe(SCRIM_LIGHT);
    expect(scrimColor(true, false)).toBe(SCRIM_DARK);
    expect(scrimColor(true, true)).toBe(SCRIM_AMOLED);
  });

  it('no popup keeps its own black overlay', () => {
    const POPUPS = [
      'BudgetEditModal.tsx', 'CadenceSwitchModal.tsx', 'CustomDatePickerModal.tsx', 'OtaUpdateModal.tsx',
      'PeriodRenewalModal.tsx', 'VaultSpendingGuardModal.tsx', 'DepositGullakModal.styles.ts',
      'StreakCalendarModal.styles.ts', 'MoneyExplainerModal.tsx', 'profile/DeleteAccountModal.tsx',
      'profile/EditProfileModal.tsx', 'profile/PauseBudgetModal.tsx',
    ];
    for (const f of POPUPS) {
      expect(read(`src/components/${f}`), f).not.toMatch(/rgba\(0, ?0, ?0, ?0\.(4|5|55|65|7|72|75)\)/);
    }
  });
});

describe('Empty states: one design everywhere', () => {
  const USERS: Array<[string, 'screen' | 'section']> = [
    ['screens/HistoryScreen.tsx', 'screen'],
    ['screens/NotificationsScreen.tsx', 'screen'],
    ['screens/LedgerScreen.tsx', 'screen'],
    ['screens/autolog/AutoLogReviewScreen.tsx', 'screen'],
    ['screens/FaqScreen.tsx', 'section'],
    ['components/savings/SavingsHistorySection.tsx', 'section'],
    ['screens/CategoryDetailScreen.tsx', 'section'],
    ['screens/InsightsScreen.tsx', 'section'],
    ['screens/DateRangeScreen.tsx', 'section'],
  ];

  it.each(USERS)('%s uses the shared EmptyState (%s)', (file, size) => {
    const src = read(`src/${file}`);
    expect(src).toContain('<EmptyState');
    if (size === 'section') expect(src).toMatch(/<EmptyState\s+size="section"/);
    // No hand-made flat grey icon circle (design-system §9.9: icon badges are GradientIconBadge).
    expect(src).not.toMatch(/styles\.iconCircle\b/);
  });

  it('EmptyState: gradient badge, bold title, one muted line, compact button; no motion of its own', () => {
    const src = read('src/components/ui/EmptyState.tsx');
    expect(src).toContain('<GradientIconBadge');
    expect(src).toContain('screen: { badge: 72, icon: 32, title: FontSize.titleMedium');
    expect(src).toContain('section: { badge: 56, icon: 26, title: FontSize.titleSmall');
    expect(src).toContain('size="compact"');
    expect(src).not.toMatch(/react-native-reanimated|Animated\./);
  });
});

describe('Section labels: one letter spacing for every small UPPERCASE label', () => {
  it('the token is 0.8', () => {
    expect(LetterSpacing.label).toBe(0.8);
  });

  it('every caption-size uppercase label uses LetterSpacing.label', () => {
    const offenders: string[] = [];
    for (const file of walk(SRC)) {
      const source = readFileSync(file, 'utf8');
      const at = source.indexOf('StyleSheet.create(');
      if (at < 0) continue;
      for (const m of source.slice(at).matchAll(/^ {2}(\w+): \{([^{}]*)\}/gm)) {
        const block = m[2];
        if (!/textTransform:\s*'uppercase'/.test(block) || !/fontSize:\s*FontSize\.caption\b/.test(block)) continue;
        if (!/letterSpacing:\s*LetterSpacing\.label\b/.test(block)) offenders.push(`${rel(file)} ${m[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the all-caps captions written in capitals use it too', () => {
    for (const [file, key] of [
      ['src/screens/LedgerScreen.tsx', 'summaryLabel'], ['src/screens/LedgerScreen.tsx', 'sectionLabel'],
      ['src/components/HeroDetailsSheet.tsx', 'heroLabel'], ['src/components/WelcomeBackGapModal.tsx', 'amountLabel'],
      ['src/components/split/SettleExpenseSheet.tsx', 'sectionLabel'], ['src/components/split/MoneyBackSheet.tsx', 'breakdownHeader'],
    ]) {
      expect(read(file), `${file} ${key}`).toMatch(new RegExp(`${key}: \\{[^{}]*letterSpacing: LetterSpacing\\.label`));
    }
  });
});

describe('docs/design-system.md matches src/config/theme.ts', () => {
  const doc = read('docs/design-system.md');
  it('LetterSpacing.label', () => {
    expect(doc).toContain(`\`LetterSpacing.label\` | \`${LetterSpacing.label}px\``);
  });
  it.each(Object.entries(FontSize))('FontSize.%s = %ipx', (name, value) => {
    expect(doc).toContain(`\`FontSize.${name}\` | \`${value}px\``);
  });
  it.each(Object.entries(BorderRadius))('BorderRadius.%s = %ipx', (name, value) => {
    expect(doc).toContain(`\`BorderRadius.${name}\` | \`${value}px\``);
  });
  it.each(Object.entries(Spacing))('Spacing.%s = %ipx', (name, value) => {
    expect(doc).toContain(`\`Spacing.${name}\` | \`${value}px\``);
  });
  it.each(Object.entries(ControlHeight))('ControlHeight.%s = %ipx', (name, value) => {
    expect(doc).toContain(`\`ControlHeight.${name}\` | \`${value}px\``);
  });
  it('theme surface colours', () => {
    for (const hex of [LightColors.background, DarkColors.background, DarkColors.card, DarkColors.cardSubtle, AmoledColors.card]) {
      expect(doc).toContain(hex);
    }
  });
});

describe('Light theme: mint / coral used as text are readable (Home accents, all money amounts)', () => {
  it('mintText / coralText reach 4.5:1 on every light surface', () => {
    for (const token of ['mintText', 'coralText'] as const) {
      for (const bg of [LightColors.card, LightColors.background, LightColors.cardSubtle]) {
        expect(contrastRatio(LightColors[token], bg), `${token} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('Dark and AMOLED keep the exact brand mint / coral (no visual change there)', () => {
    for (const c of [DarkColors, AmoledColors]) {
      expect(c.mintText).toBe(c.mint);
      expect(c.coralText).toBe(c.coral);
    }
  });

  it('amounts and the Home accents use the text tokens', () => {
    const amount = read('src/components/ui/AmountText.tsx');
    expect(amount).toContain("? colors.mintText");
    // A normal expense is not coloured (owner decision 2026-11-25): only income is mint.
    expect(amount).not.toContain("? colors.coralText");
    const home = read('src/screens/HomeScreen.tsx');
    expect(home).toContain('styles.historyAffordanceText, { color: colors.mintText');
    expect(home).toContain('styles.networkStatusText, { color: colors.mintText }');
  });
});

describe('No faint accent text anywhere (Light): text uses mintText / coralText', () => {
  // A <Text> colour from the light brand accents (mint / coral family) is 1.4–2.3:1 on Light.
  // Allowed: the Onboarding chart segment colours (not text).
  const ACC = '(peachCoral|coral|mintGreen|mint|mintDark|mintGreenDark)';
  const TEXT_COLOUR = new RegExp(
    String.raw`(?<![A-Za-z])color:\s*(?:(?:isDark|colors\.isDark)\s*\?\s*colors\.\w+\s*:\s*)?colors\.` + ACC + String.raw`\b(?![A-Za-z])`,
    'g'
  );
  const ALLOWED_FILES = ['screens/OnboardingScreen.tsx'];

  it('no screen or component colours text with a light accent directly', () => {
    const offenders: string[] = [];
    for (const file of walk(SRC).filter((f) => f.endsWith('.tsx'))) {
      if (ALLOWED_FILES.includes(rel(file))) continue;
      const lines = readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line, i) => {
        for (const m of line.matchAll(TEXT_COLOUR)) {
          // `isDark ? <accent> : …` keeps the accent for Dark only, which is fine.
          if (/\?\s*colors\.(mintGreenDark|mintDark|mintGreen|coral|peachCoral)\s*:\s*colors\.(mintText|coralText)/.test(line)) continue;
          if (/backgroundColor|borderColor|shadowColor/.test(line.slice(Math.max(0, (m.index ?? 0) - 12), m.index))) continue;
          const ctx = lines.slice(Math.max(0, i - 3), i + 1).join(' ');
          if (/<Text|Text\b|Label|label|tag|toast|meta|chip|badge|link|done|error|Error|beta|step|version|amount|owed/i.test(ctx)) {
            offenders.push(`${rel(file)}:${i + 1}`);
          }
        }
      });
    }
    expect(offenders).toEqual([]);
  });
});

describe('Add Transaction details are one inset grouped card (FormGroup / FormRow), not a stack of pills', () => {
  it('primary choices (category, paid via, what is this money) are full-size sections; date, split and note are rows of ONE FormGroup; transfer is its own one-row card', () => {
    const screen = read('src/screens/ExpenseFormScreen.tsx');
    expect(screen.match(/<FormGroup\b/g)).toHaveLength(1);
    expect(screen).toContain('title="Date"');
    expect(screen).toContain('icon={PenLine}');
    expect(screen).toContain("{isIncome ? 'ADDED VIA' : 'PAID VIA'}");
    // What is this money? comes before the category (it decides whether a category is needed).
    expect(screen.indexOf('<MoneyBackExtras')).toBeLessThan(screen.indexOf('Category Selector'));
    // Rows use a plain line icon, no tile per row.
    expect(read('src/components/ui/FormGroup.tsx')).not.toContain('iconTile');
    // Old pill fields are gone: no separate DATE / NOTE labels, no 56dp pill inputs.
    expect(screen).not.toContain('NOTE (OPTIONAL)');
    expect(screen).not.toContain('datePickerButton');
    expect(read('src/screens/ExpenseFormScreen.styles.ts')).not.toMatch(/inputContainer:/);

    // Self-transfer is a one-line row INSIDE the details card (no own card, no two-line subtitle);
    // its meaning shows under the title only once the switch is on.
    const transfer = read('src/components/transfer/TransferExtras.tsx');
    expect(transfer).not.toContain('<FormGroup');
    expect(transfer).toContain('<FormRow');
    expect(transfer).not.toMatch(/<FormRow[^>]*\bsubtitle=/);
    expect(transfer).not.toContain('>TRANSFER</Text>');
    expect(screen.indexOf('<TransferExtras')).toBeGreaterThan(screen.indexOf('<FormGroup'));
    expect(screen.indexOf('<TransferExtras')).toBeLessThan(screen.indexOf('</FormGroup>'));
    // "Yes, always" is never a dead (disabled) button: without a note it takes the user to the note field.
    expect(transfer).not.toMatch(/disabled=\{disabled\}/);
    expect(transfer).toMatch(/if \(m === 'always' && !p\.canRemember\) p\.onNeedNote\?\.\(\)/);
    expect(screen).toContain('onNeedNote={() => noteInputRef.current?.focus()}');
    // The Save button is 60dp always: it never shrinks while the keyboard is open (owner, 2026-11-21).
    expect(screen).toContain('const buttonHeight = ControlHeight.cta;');
    expect(screen).not.toContain('saveButtonKeyboard');
    const split = read('src/components/split/SplitExtras.tsx');
    expect(split).toContain('<FormRow');
    expect(split).not.toContain('>SPLIT</Text>');
    expect(split).not.toContain('pillTrigger');
  });

  it('the split switch reveals the editor without claiming the keyboard (Save button kept its keyboard size)', () => {
    const split = read('src/components/split/SplitExtras.tsx');
    expect(split).toMatch(/if \(on\) onReveal\?\.\(\)/);
    expect(split).not.toMatch(/if \(on\) onFieldFocus\?\.\(\)/);
    expect(read('src/screens/ExpenseFormScreen.tsx')).toContain('onReveal={handleSplitReveal}');
  });

  it('both switches in the form are the one app-wide toggle size (58x30), no smaller one', () => {
    for (const f of ['src/components/split/SplitExtras.tsx', 'src/components/transfer/TransferExtras.tsx']) {
      expect(read(f)).toMatch(/<AnimatedToggle\b/);
      expect(read(f)).not.toMatch(/<AnimatedToggle[^>]*\b(width|height)=/);
    }
  });

  it('choice controls are full 48dp tracks on cardSubtle (never thin); the mode switch is one step bigger (56dp, full width)', () => {
    const pay = read('src/components/BouncyPaymentToggle.tsx');
    expect(pay).toContain('height={ControlHeight.standard}');
    expect(pay).toContain('backgroundColor={colors.cardSubtle}');
    expect(pay).not.toContain('ControlHeight.compact');
    const money = read('src/components/split/MoneyBackExtras.tsx');
    expect(money).toContain('height={ControlHeight.standard}');
    expect(money).toContain('>WHAT IS THIS MONEY?</Text>');
    expect(read('src/components/BouncyTypeToggle.tsx')).toContain('height={ControlHeight.row}');
  });

  it('"What is this money?" fits its three options at the normal size', () => {
    const extras = read('src/components/split/MoneyBackExtras.tsx');
    expect(extras).toContain("{ key: 'friend', label: 'Paid back' }");
    expect(extras).not.toContain('fontSize={13}');
  });

  it('Add Category previews the real gradient badge and uses the 56dp pill field', () => {
    const src = read('src/screens/AddEditCategoryScreen.tsx');
    expect(src).toContain('<GradientIconBadge size={80} color={selectedColor}');
    expect(src).toMatch(/inputContainer: \{[^}]*height: ControlHeight\.row,[^}]*borderRadius: BorderRadius\.pill/);
  });
});

describe('FAQ is a help centre in the app language', () => {
  const faq = read('src/screens/FaqScreen.tsx');
  it('topics use the shared pill filter, questions sit in one card per topic, chevrons turn', () => {
    expect(faq).toContain('<BouncyCategoryFilter');
    expect(faq).toContain('<ChevronRotator');
    expect(faq).toContain('styles.groupCard');
    expect(faq).not.toContain('styles.badge');
  });
});

describe('Nothing important is cut off', () => {
  it('the expense note on Expense Detail is shown in full', () => {
    const src = read('src/screens/ExpenseDetailScreen.tsx');
    expect(src).not.toMatch(/numberOfLines=\{\d+\}[^>]*styles\.noteValue|styles\.noteValue[^>]*numberOfLines/);
  });
});
