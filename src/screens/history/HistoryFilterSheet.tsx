import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet, Keyboard } from 'react-native';
import { format } from 'date-fns/format';
import { parseISO } from 'date-fns/parseISO';
import { BottomSheetModal } from '../../components/ui/BottomSheetModal';
import { AppButton } from '../../components/ui/AppButton';
import { PressableOpacity } from '../../components/ui/PressableOpacity';
import { CustomDatePickerModal } from '../../components/CustomDatePickerModal';
import { useTheme } from '../../store/themeStore';
import { BorderRadius, ControlHeight, FontFamily, FontSize, LineHeight, Spacing } from '../../config/theme';
import { PRESS_DIM_OPACITY } from '../../lib/pressFeedback';
import { toDateKey } from '../../money/dateKeys';
import {
  AMOUNT_OPTIONS, DATE_OPTIONS, HistoryFilters, NO_FILTERS, PAYMENT_OPTIONS, TYPE_OPTIONS,
  activeFilterChips, amountLabel, datesOf, parseAmountLimit,
} from '../../lib/historyFilters';

interface Props {
  visible: boolean;
  filters: HistoryFilters;
  /** How many rows these filters would show (search and category included). */
  countFor: (filters: HistoryFilters) => number;
  /** Gullak deposits are only in History in Budget Mode. */
  showGullak: boolean;
  onApply: (filters: HistoryFilters) => void;
  onClose: () => void;
}

const toggle = <T,>(list: T[], item: T): T[] => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
const limitText = (n: number | null) => (n === null ? '' : String(n));

/** Filters of the History page. Nothing changes in the list until "Show …" is tapped; closing keeps the old filters. */
export const HistoryFilterSheet: React.FC<Props> = ({ visible, filters, countFor, showGullak, onApply, onClose }) => {
  const { colors, isDark } = useTheme();
  const [draft, setDraft] = useState(filters);
  const [minText, setMinText] = useState('');
  const [maxText, setMaxText] = useState('');
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);

  const load = (f: HistoryFilters) => {
    setDraft(f);
    setMinText(limitText(f.min));
    setMaxText(limitText(f.max));
  };
  useEffect(() => {
    if (visible) load(filters);
    // Only when the sheet opens: the choices must not reset while it is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const todayKey = toDateKey(new Date());
  const min = parseAmountLimit(minText);
  const max = parseAmountLimit(maxText);
  const next = useMemo<HistoryFilters>(() => ({ ...draft, min, max }), [draft, min, max]);
  const amountError = min !== null && max !== null && min > max;
  const count = useMemo(() => (visible && !amountError ? countFor(next) : 0), [visible, amountError, countFor, next]);
  const { from, to } = datesOf(draft, todayKey);
  // The picker resets its choice when `value` changes, so it must stay the same object while it is open.
  const pickerValue = useMemo(() => parseISO((picking === 'to' ? to : from) || todayKey), [picking, from, to, todayKey]);

  const choice = (key: string, label: string, selected: boolean, onPress: () => void) => (
    <PressableOpacity
      key={key}
      activeOpacity={PRESS_DIM_OPACITY}
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4 }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={[
        styles.choice,
        selected
          ? { backgroundColor: colors.mintGreen, borderColor: colors.mintGreen }
          : { backgroundColor: colors.cardSubtle, borderColor: colors.borderSubtle },
      ]}
    >
      <Text style={[styles.choiceText, { color: selected ? colors.forestGreen : colors.textPrimary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {label}
      </Text>
    </PressableOpacity>
  );

  // Equal columns, so the chips line up with each other and with the boxes below them.
  const grid = (columns: 2 | 3, chips: React.ReactElement[]) => (
    <View style={styles.choices}>
      {Array.from({ length: Math.ceil(chips.length / columns) }, (_, row) => {
        const cells = chips.slice(row * columns, (row + 1) * columns);
        return (
          <View key={row} style={styles.choiceRow}>
            {cells}
            {Array.from({ length: columns - cells.length }, (_empty, i) => <View key={`empty-${i}`} style={styles.emptyCell} />)}
          </View>
        );
      })}
    </View>
  );

  const section = (title: string, children: React.ReactNode) => (
    <View>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.textPrimary }]}>{title}</Text>
      {children}
    </View>
  );

  const dateField = (which: 'from' | 'to', label: string, value: string | null) => {
    const text = value ? format(parseISO(value), 'd MMM yyyy') : 'Any date';
    return (
      <PressableOpacity
        activeOpacity={PRESS_DIM_OPACITY}
        onPress={() => {
          Keyboard.dismiss();
          setPicking(which);
        }}
        accessibilityRole="button"
        accessibilityLabel={`${label} date, ${text}`}
        style={[styles.field, { backgroundColor: colors.inputBg }]}
      >
        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>{label}</Text>
        <Text
          style={[styles.fieldValue, { color: value ? colors.textPrimary : colors.textMuted }]}
          numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
        >
          {text}
        </Text>
      </PressableOpacity>
    );
  };

  const amountField = (label: string, value: string, onChange: (text: string) => void, placeholder: string) => (
    <View style={styles.amountBox}>
      <Text style={[styles.fieldLabel, styles.amountLabel, { color: colors.textSecondary }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={(text) => onChange(text.replace(/[^0-9.]/g, ''))}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        keyboardType="decimal-pad"
        returnKeyType="done"
        maxLength={10}
        accessibilityLabel={`${label} amount in rupees`}
        style={[styles.field, styles.fieldValue, styles.input, { backgroundColor: colors.inputBg, color: colors.textPrimary }]}
      />
    </View>
  );

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title="Filters"
      colors={colors}
      isDark={isDark}
      avoidKeyboard
      contentStyle={styles.content}
      footer={
        <View style={styles.footer}>
          <AppButton
            label="Clear all"
            variant="secondary"
            size="cta"
            disabled={activeFilterChips(next).length === 0 && !minText && !maxText}
            onPress={() => load(NO_FILTERS)}
            style={styles.clear}
          />
          <AppButton
            label={count === 0 ? 'No matches' : count === 1 ? 'Show 1 entry' : `Show ${count} entries`}
            size="cta"
            disabled={count === 0}
            onPress={() => onApply(next)}
            style={styles.apply}
          />
        </View>
      }
    >
      {section('Type', (
        grid(3, TYPE_OPTIONS.filter((o) => showGullak || o.key !== 'gullak').map((o) =>
            choice(o.key, o.label, draft.types.includes(o.key), () => setDraft((d) => ({ ...d, types: toggle(d.types, o.key) })))
          ))
      ))}

      {section('Amount', (
        <>
          {grid(2, AMOUNT_OPTIONS.map((o) => {
              const selected = min === o.min && max === o.max;
              return choice(amountLabel(o.min, o.max), amountLabel(o.min, o.max), selected, () => {
                setMinText(selected ? '' : limitText(o.min));
                setMaxText(selected ? '' : limitText(o.max));
              });
            }))}
          <View style={styles.fields}>
            {amountField('Minimum ₹', minText, setMinText, '0')}
            {amountField('Maximum ₹', maxText, setMaxText, 'No limit')}
          </View>
          {amountError && (
            <Text accessibilityLiveRegion="polite" style={[styles.error, { color: colors.danger }]}>
              The minimum is more than the maximum.
            </Text>
          )}
        </>
      ))}

      {section('Date', (
        <>
          {grid(3, DATE_OPTIONS.map((o) =>
              choice(o.key, o.label, draft.preset === o.key, () =>
                setDraft((d) => ({ ...d, preset: d.preset === o.key ? null : o.key, from: null, to: null }))
              )
            ))}
          <View style={styles.fields}>
            {dateField('from', 'From', from)}
            {dateField('to', 'To', to)}
          </View>
        </>
      ))}

      {section('Paid with', (
        grid(3, PAYMENT_OPTIONS.map((o) =>
            choice(o.key, o.label, draft.payments.includes(o.key), () => setDraft((d) => ({ ...d, payments: toggle(d.payments, o.key) })))
          ))
      ))}

      {section('Order', (
        grid(2, [choice('newest', 'Newest first', !draft.oldestFirst, () => setDraft((d) => ({ ...d, oldestFirst: false }))),
          choice('oldest', 'Oldest first', draft.oldestFirst, () => setDraft((d) => ({ ...d, oldestFirst: true })))])
      ))}

      <CustomDatePickerModal
        visible={picking !== null}
        title={picking === 'to' ? 'To date' : 'From date'}
        value={pickerValue}
        minDate={picking === 'to' && from ? parseISO(from) : undefined}
        maxDate={picking === 'from' && to ? parseISO(to) : undefined}
        onConfirm={(date) => {
          const key = toDateKey(date);
          setDraft((d) => ({ ...d, preset: null, from: picking === 'from' ? key : from, to: picking === 'to' ? key : to }));
        }}
        onClose={() => setPicking(null)}
      />
    </BottomSheetModal>
  );
};

const styles = StyleSheet.create({
  content: { gap: Spacing.surface, paddingBottom: Spacing.element },
  sectionTitle: { fontSize: FontSize.bodySmall, fontFamily: FontFamily.semibold, marginBottom: Spacing.element },
  choices: { gap: Spacing.element },
  choiceRow: { flexDirection: 'row', gap: Spacing.element },
  emptyCell: { flex: 1 },
  choice: {
    flex: 1,
    height: ControlHeight.compact,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.micro,
    borderRadius: BorderRadius.pill,
    borderWidth: 1,
  },
  choiceText: { alignSelf: 'stretch', textAlign: 'center', fontSize: FontSize.bodySmall, lineHeight: LineHeight.bodySmall, fontFamily: FontFamily.semibold },
  fields: { flexDirection: 'row', gap: Spacing.element, marginTop: Spacing.element },
  field: {
    flex: 1,
    height: ControlHeight.row,
    borderRadius: BorderRadius.input,
    justifyContent: 'center',
    paddingHorizontal: Spacing.group,
  },
  fieldLabel: { fontSize: FontSize.caption, fontFamily: FontFamily.medium },
  fieldValue: { fontSize: FontSize.body, fontFamily: FontFamily.semibold },
  amountBox: { flex: 1 },
  amountLabel: { position: 'absolute', top: 10, left: Spacing.group, zIndex: 1, pointerEvents: 'none' },
  // The box itself is the input, so a tap anywhere on it (the label too) opens the keyboard.
  input: { flex: 0, paddingTop: Spacing.block, paddingBottom: 0 },
  error: { fontSize: FontSize.caption, fontFamily: FontFamily.medium, marginTop: Spacing.element },
  footer: { flexDirection: 'row', gap: Spacing.group },
  clear: { flex: 2 },
  apply: { flex: 3 },
});
