/**
 * The one surface behind a group of Insights rows. Rows are separated by a hairline that starts after the icon,
 * so a section reads as one list instead of a stack of separate cards.
 */
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useTheme } from '../store/themeStore';
import { BorderRadius, Spacing } from '../config/theme';

export const InsightList: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { colors } = useTheme();
  const rows = React.Children.toArray(children).filter(Boolean);
  if (rows.length === 0) return null;

  return (
    <View style={[styles.list, { backgroundColor: colors.card, borderColor: colors.border }]}>
      {rows.map((row, i) => (
        <React.Fragment key={i}>
          {i > 0 && <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />}
          {row}
        </React.Fragment>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  list: {
    borderRadius: BorderRadius.card,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    marginTop: Spacing.micro,
  },
  // 16 padding + 40 icon + 16 gap: the line starts under the text.
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: Spacing.block + 40 + Spacing.block,
  },
});
