import React, { useState, useEffect, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
} from 'react-native';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import CalendarIcon from 'lucide-react-native/icons/calendar';
import { format } from 'date-fns/format';
import { isToday as checkIsToday } from 'date-fns/isToday';
import { isYesterday as checkIsYesterday } from 'date-fns/isYesterday';
import { isSameDay } from 'date-fns/isSameDay';
import { useTheme } from '../store/themeStore';
import { Spacing, BorderRadius, FontSize, FontFamily, LetterSpacing } from '../config/theme';
import { FIXED_SHAPE_MAX_FONT_SCALE } from '../lib/fontScale';
import { PressableOpacity } from './ui/PressableOpacity';
import { AppButton } from './ui/AppButton';
import { PRESS_DIM_OPACITY } from '../lib/pressFeedback';
import { useScrimColor } from '../hooks/useScrimColor';

interface CustomDatePickerModalProps {
  visible: boolean;
  value: Date;
  onConfirm: (date: Date) => void;
  onClose: () => void;
  maxDate?: Date;
  /** Earliest day that can be picked (compared by day). */
  minDate?: Date;
  /** Small label above the picked date. */
  title?: string;
}

const DAYS_OF_WEEK = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export const CustomDatePickerModal: React.FC<CustomDatePickerModalProps> = ({
  visible,
  value,
  onConfirm,
  onClose,
  maxDate,
  minDate,
  title = 'SELECT DATE',
}) => {
  const { colors } = useTheme();
  const scrim = useScrimColor();

  // Internal selected date (only confirmed when user presses "Done")
  const [tempDate, setTempDate] = useState<Date>(value);
  // Month being viewed
  const [viewingDate, setViewingDate] = useState<Date>(value);

  useEffect(() => {
    if (visible) {
      const initial = value || new Date();
      setTempDate(initial);
      setViewingDate(new Date(initial.getFullYear(), initial.getMonth(), 1));
    }
  }, [visible, value]);

  const viewingYear = viewingDate.getFullYear();
  const viewingMonth = viewingDate.getMonth();

  // Month navigation
  const handlePrevMonth = () => {
    setViewingDate(new Date(viewingYear, viewingMonth - 1, 1));
  };

  const handleNextMonth = () => {
    setViewingDate(new Date(viewingYear, viewingMonth + 1, 1));
  };

  const minTime = minDate ? new Date(minDate.getFullYear(), minDate.getMonth(), minDate.getDate()).getTime() : null;
  const isOutOfRange = (d: Date) =>
    (maxDate ? d.getTime() > maxDate.getTime() : false) || (minTime !== null && d.getTime() < minTime);
  const startOfDayAgo = (daysAgo: number) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - daysAgo);
    return d;
  };

  // Quick shortcuts (shown only when their day can be picked)
  const selectToday = () => {
    const today = new Date();
    setTempDate(today);
    setViewingDate(new Date(today.getFullYear(), today.getMonth(), 1));
  };

  const selectYesterday = () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    setTempDate(yesterday);
    setViewingDate(new Date(yesterday.getFullYear(), yesterday.getMonth(), 1));
  };

  // Build calendar matrix
  const calendarCells = useMemo(() => {
    const daysInMonth = new Date(viewingYear, viewingMonth + 1, 0).getDate();
    const firstDayOfWeek = new Date(viewingYear, viewingMonth, 1).getDay();

    const cells: Array<{
      day: number | null;
      date: Date | null;
      isSelected: boolean;
      isTodayDate: boolean;
      isDisabled: boolean;
    }> = [];

    // Leading blanks
    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({
        day: null,
        date: null,
        isSelected: false,
        isTodayDate: false,
        isDisabled: true,
      });
    }

    // Days in current month
    for (let d = 1; d <= daysInMonth; d++) {
      const cellDate = new Date(viewingYear, viewingMonth, d);
      const isSelected = isSameDay(cellDate, tempDate);
      const isTodayDate = checkIsToday(cellDate);
      const isDisabled = isOutOfRange(cellDate);

      cells.push({
        day: d,
        date: cellDate,
        isSelected,
        isTodayDate,
        isDisabled,
      });
    }

    return cells;
  }, [viewingYear, viewingMonth, tempDate, maxDate, minTime]);

  const isCurrentSelectionToday = checkIsToday(tempDate);
  const isCurrentSelectionYesterday = checkIsYesterday(tempDate);

  const handleConfirm = () => {
    onConfirm(tempDate);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={[styles.overlay, { backgroundColor: scrim }]}>
        <Pressable style={styles.backdrop} onPress={onClose} accessible={false} importantForAccessibility="no" />

        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.card,
              borderColor: colors.borderSubtle,
            },
          ]}
        >
          {/* Top Banner: Selected Date Summary */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Text
                style={[
                  styles.headerSubtitle,
                  { color: colors.textSecondary, fontFamily: FontFamily.bold },
                ]}
              >
                {title}
              </Text>
              <Text
                style={[
                  styles.headerTitle,
                  { color: colors.textPrimary, fontFamily: FontFamily.bold },
                ]}
              >
                {format(tempDate, 'EEE, d MMM yyyy')}
              </Text>
            </View>
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: colors.mintGreenSoft },
              ]}
            >
              <CalendarIcon size={20} color={colors.mintGreen} />
            </View>
          </View>

          {/* Quick Shortcuts */}
          <View style={styles.shortcutsRow}>
            {!isOutOfRange(startOfDayAgo(0)) && (
            <PressableOpacity activeOpacity={PRESS_DIM_OPACITY}
              onPress={selectToday}
              style={[
                styles.shortcutChip,
                isCurrentSelectionToday
                  ? { backgroundColor: colors.mintGreen, borderColor: colors.mintGreen }
                  : { backgroundColor: colors.cardSubtle, borderColor: colors.borderSubtle },
              ]}
            >
              <Text
                style={[
                  styles.shortcutChipText,
                  {
                    color: isCurrentSelectionToday ? '#1A2B4C' : colors.textPrimary,
                    fontFamily: isCurrentSelectionToday ? FontFamily.bold : FontFamily.semibold,
                  },
                ]}
              >
                Today
              </Text>
            </PressableOpacity>
            )}

            {!isOutOfRange(startOfDayAgo(1)) && (
            <PressableOpacity activeOpacity={PRESS_DIM_OPACITY}
              onPress={selectYesterday}
              style={[
                styles.shortcutChip,
                isCurrentSelectionYesterday
                  ? { backgroundColor: colors.mintGreen, borderColor: colors.mintGreen }
                  : { backgroundColor: colors.cardSubtle, borderColor: colors.borderSubtle },
              ]}
            >
              <Text
                style={[
                  styles.shortcutChipText,
                  {
                    color: isCurrentSelectionYesterday ? '#1A2B4C' : colors.textPrimary,
                    fontFamily: isCurrentSelectionYesterday ? FontFamily.bold : FontFamily.semibold,
                  },
                ]}
              >
                Yesterday
              </Text>
            </PressableOpacity>
            )}
          </View>

          {/* Month & Year Navigation Row */}
          <View style={styles.monthNavRow}>
            <Pressable
              accessibilityRole="button" accessibilityLabel="Previous month" hitSlop={6}
              onPress={handlePrevMonth}
              style={({ pressed }) => [
                styles.navArrow,
                {
                  backgroundColor: colors.cardSubtle,
                  borderColor: colors.borderSubtle,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <ChevronLeft size={20} color={colors.textPrimary} />
            </Pressable>

            <Text
              style={[
                styles.monthLabel,
                { color: colors.textPrimary, fontFamily: FontFamily.bold },
              ]}
            >
              {format(viewingDate, 'MMMM yyyy')}
            </Text>

            <Pressable
              accessibilityRole="button" accessibilityLabel="Next month" hitSlop={6}
              onPress={handleNextMonth}
              style={({ pressed }) => [
                styles.navArrow,
                {
                  backgroundColor: colors.cardSubtle,
                  borderColor: colors.borderSubtle,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <ChevronRight size={20} color={colors.textPrimary} />
            </Pressable>
          </View>

          {/* Day of Week Headers */}
          <View style={styles.daysOfWeekRow}>
            {DAYS_OF_WEEK.map((d, index) => (
              <View key={index} style={styles.dayOfWeekCell}>
                <Text
                  maxFontSizeMultiplier={FIXED_SHAPE_MAX_FONT_SCALE}
                  style={[
                    styles.dayOfWeekText,
                    { color: colors.textMuted, fontFamily: FontFamily.bold },
                  ]}
                >
                  {d}
                </Text>
              </View>
            ))}
          </View>

          {/* Days Grid */}
          <View style={styles.calendarGrid}>
            {calendarCells.map((cell, index) => {
              if (cell.day === null || !cell.date) {
                return <View key={`blank-${index}`} style={styles.dayCell} />;
              }

              return (
                <View key={`day-${cell.day}`} style={styles.dayCell}>
                  <PressableOpacity activeOpacity={PRESS_DIM_OPACITY}
                    disabled={cell.isDisabled}
                    onPress={() => {
                      if (cell.date) {
                        setTempDate(cell.date);
                      }
                    }}
                    style={[
                      styles.dayButton,
                      cell.isSelected && {
                        backgroundColor: colors.mintGreen,
                      },
                      !cell.isSelected && cell.isTodayDate && {
                        borderWidth: 1.5,
                        borderColor: colors.mintGreen,
                        backgroundColor: colors.mintGreenSoft,
                      },
                      cell.isDisabled && { opacity: 0.25 },
                    ]}
                  >
                    <Text
                      maxFontSizeMultiplier={FIXED_SHAPE_MAX_FONT_SCALE}
                      style={[
                        styles.dayText,
                        {
                          color: cell.isSelected
                            ? colors.forestGreen
                            : cell.isTodayDate
                            ? colors.mintGreen
                            : colors.textPrimary,
                          fontFamily: cell.isSelected || cell.isTodayDate
                            ? FontFamily.bold
                            : FontFamily.semibold,
                        },
                      ]}
                    >
                      {cell.day}
                    </Text>
                  </PressableOpacity>
                </View>
              );
            })}
          </View>

          {/* Action Footer Buttons */}
          <View style={styles.actionsRow}>
            <AppButton label="Cancel" onPress={onClose} variant="secondary" style={styles.cancelButton} />
            <AppButton label="Done" onPress={handleConfirm} variant="primary" style={styles.confirmButton} />
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.surface,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: BorderRadius.cardLarge,
    borderWidth: 1,
    padding: 22,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.25,
        shadowRadius: 16,
      },
      android: {
        elevation: 12,
      },
    }),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.block,
  },
  headerLeft: {
    flex: 1,
  },
  headerSubtitle: {
    fontSize: 11,
    letterSpacing: LetterSpacing.label,
    textTransform: 'uppercase',
    marginBottom: Spacing.micro,
  },
  headerTitle: {
    fontSize: FontSize.cta,
  },
  iconBadge: {
    width: 42,
    height: 42,
    borderRadius: BorderRadius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: Spacing.group,
  },
  shortcutsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 18,
  },
  shortcutChip: {
    paddingHorizontal: Spacing.block,
    paddingVertical: Spacing.element,
    borderRadius: BorderRadius.pill,
    borderWidth: 1,
  },
  shortcutChipText: {
    fontSize: 13,
  },
  monthNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingHorizontal: Spacing.micro,
  },
  navArrow: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: {
    fontSize: FontSize.body,
  },
  daysOfWeekRow: {
    flexDirection: 'row',
    marginBottom: Spacing.element,
  },
  dayOfWeekCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.micro,
  },
  dayOfWeekText: {
    fontSize: FontSize.caption,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: Spacing.surface,
  },
  dayCell: {
    width: `${100 / 7}%`,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },
  dayButton: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    fontSize: FontSize.bodySmall,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: Spacing.group,
    alignItems: 'center',
  },
  cancelButton: {
    flex: 1,
  },
  confirmButton: {
    flex: 1.4,
  },
});
