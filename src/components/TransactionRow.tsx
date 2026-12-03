import React, { useMemo } from 'react';
import { Animated } from 'react-native';
import IndianRupee from 'lucide-react-native/icons/indian-rupee';
import Wallet from 'lucide-react-native/icons/wallet';
import { format } from 'date-fns/format';
import { Expense } from '../store/expenseStore';
import { Category } from '../store/categoryStore';
import { useTheme } from '../store/themeStore';
import { getCategoryIcon } from '../lib/iconUtils';
import { GradientIconBadge } from './GradientIconBadge';
import { ItemRowShell } from './ui/ItemRowShell';
import { isRecoveryClass } from '../lib/transactionUtils';
import { grossAmountOf } from '../lib/splitLedger';
import { formatCurrency } from '../lib/formatters';
import { UNCATEGORISED_NAME } from '../lib/insightsCommon';
import { historyRowTimeLabel, recentRowDateLabel } from '../lib/historyRows';

export type TxRowProps = {
  expense: Expense;
  category: Category | undefined;
  isIncome: boolean;
  colors: ReturnType<typeof useTheme>['colors'];
  isDark: boolean;
  onPress?: () => void;
  phaseAOpacity?: Animated.AnimatedInterpolation<number> | Animated.Value;
  phaseATranslateY?: Animated.AnimatedInterpolation<number> | Animated.Value;
  /** 'historyTime': under a History day heading, show only the time it was logged (never the date again). */
  dateMode?: 'date' | 'historyTime';
};

const TransactionRowBase: React.FC<TxRowProps> = ({
  expense,
  category,
  isIncome,
  colors,
  isDark,
  onPress,
  phaseAOpacity,
  phaseATranslateY,
  dateMode = 'date',
}) => {
  const IconComp = category ? (getCategoryIcon(category.icon) ?? IndianRupee) : (isIncome ? Wallet : IndianRupee);
  const catColor = category?.color ?? (isIncome ? '#ADEBB3' : '#FFD3AC');

  // History: the time sits in the subtitle, so the right side of every row is only the amount.
  const loggedTime = dateMode === 'historyTime' ? historyRowTimeLabel(expense.expense_date, expense.created_at) : '';
  const dateStr = useMemo(() => {
    if (dateMode === 'historyTime') return '';
    return recentRowDateLabel(expense.expense_date, expense.created_at, format(new Date(), 'yyyy-MM-dd'));
  }, [expense.expense_date, expense.created_at, dateMode]);

  const modeLabel =
    expense.payment_mode === 'upi'
      ? 'UPI'
      : expense.payment_mode === 'card'
        ? 'Card'
        : 'Cash';

  const isMoneyBack = isRecoveryClass(expense);
  const categoryName = isMoneyBack ? 'Money back' : (category?.name ?? (isIncome ? 'Money Added' : UNCATEGORISED_NAME));
  const hasNote = Boolean(expense.note && expense.note.trim().length > 0);
  const mainTitle = hasNote ? expense.note!.trim() : categoryName;
  let subtitle = hasNote ? `${categoryName}, ${modeLabel}` : modeLabel;
  if (loggedTime) subtitle += `, ${loggedTime.replace(' ', String.fromCharCode(160))}`; // "9:15 PM" never breaks across lines

  // The row shows what was PAID. If part of it came back, or it is split, say so (SPL-001 / SPL-003).
  const paid = grossAmountOf(expense);
  const cameBack = isIncome ? 0 : Math.max(0, paid - (Number(expense.amount) || 0));
  if (expense.split_person && Number(expense.split_amount) > 0) subtitle += ', split';
  if (cameBack > 0) subtitle += `, ${formatCurrency(cameBack)} back`;

  return (
    <ItemRowShell
      iconBadge={
        <GradientIconBadge size={48} color={catColor} isDark={isDark}>
          {({ iconColor }) => <IconComp size={22} color={iconColor} strokeWidth={2.2} />}
        </GradientIconBadge>
      }
      title={mainTitle}
      subtitle={subtitle}
      amount={paid}
      direction={isIncome ? 'income' : 'expense'}
      signed
      dateStr={dateStr}
      colors={colors}
      isDark={isDark}
      onPress={onPress}
      phaseAOpacity={phaseAOpacity}
      phaseATranslateY={phaseATranslateY}
    />
  );
};

export const TransactionRow = React.memo(TransactionRowBase);
export default TransactionRow;
