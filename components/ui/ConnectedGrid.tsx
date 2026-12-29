import { Group, Shape } from "@/constants/theme";
import type { ReactNode } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";

export function ConnectedGrid<T>({ items, columns = 3, renderTile }: {
  items: readonly T[];
  columns?: number;
  renderTile: (item: T, corners: ViewStyle) => ReactNode;
}) {
  const rowCount = Math.ceil(items.length / columns);
  return <View style={styles.grid}>
    {Array.from({ length: rowCount }, (_, row) => {
      const cells = items.slice(row * columns, (row + 1) * columns);
      return <View key={row} style={styles.row}>
        {cells.map((item, column) => renderTile(item, {
          borderTopLeftRadius: row === 0 && column === 0 ? Shape.xl : Group.inner,
          borderTopRightRadius: row === 0 && column === cells.length - 1 ? Shape.xl : Group.inner,
          borderBottomLeftRadius: row === rowCount - 1 && column === 0 ? Shape.xl : Group.inner,
          borderBottomRightRadius: row === rowCount - 1 && column === cells.length - 1 ? Shape.xl : Group.inner,
        }))}
      </View>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  grid: { gap: Group.gap },
  row: { flexDirection: "row", gap: Group.gap, alignItems: "stretch" },
});
