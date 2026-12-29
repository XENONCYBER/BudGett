import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { foregroundOnTint, Shape, Spacing, Typography } from "@/constants/theme";
import { accountTypeLabels, remainingStatement, summarizeBalances } from "@/store/account-overview";
import { ACCOUNT_ICONS, type Account } from "@/store/account-store";
import { formatMoney, walletCurrency, type CurrencyCode } from "@/store/currency";
import type { CardStatement, PaymentMethod } from "@/store/finance-accounts";
import type { InvestmentPosition } from "@/store/investments";
import { formatDay } from "@/store/planner-dates";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";

export function cardBalanceLabel(balance: number) {
    return balance < 0 ? "Owed" : balance > 0 ? "Card credit" : "Recorded balance";
}

export function statementStatus(statement: CardStatement, today: string) {
    const date = formatDay(statement.dueOn);
    const status = statement.dueOn < today ? `Overdue · ${date}` : statement.dueOn === today ? "Due today" : `Due ${date}`;
    return statement.paidMinor > 0 ? `${status} · Partially paid` : status;
}

type StripProps = {
    name: string;
    detail: string;
    value?: string;
    valueLabel?: string;
    footnote?: string;
    icon: keyof typeof MaterialCommunityIcons.glyphMap;
    tint: "mint" | "apricot" | "lilac" | "stone";
    accent?: string;
    onPress: () => void;
};

export function AccountStrip({ account, currency, note, onPress }: {
    account: Account;
    currency: CurrencyCode;
    note?: string;
    onPress: () => void;
}) {
    const code = walletCurrency(account, currency);
    const type = account.type;
    const value = Number.isFinite(account.balance) ? formatMoney(type === "credit" ? Math.abs(account.balance) : account.balance, code) : "—";
    const detail = [accountTypeLabels[type], account.purpose?.trim(), code].filter(Boolean).join(" · ");
    return <Strip name={account.name} detail={detail} value={value}
        valueLabel={type === "credit" ? cardBalanceLabel(account.balance) : type === "broker" ? "Broker cash" : undefined}
        icon={(ACCOUNT_ICONS[type] || "wallet") as StripProps["icon"]}
        tint={type === "credit" ? "apricot" : type === "broker" ? "lilac" : type === "cash" ? "stone" : "mint"}
        accent={/^#[\da-f]{6}$/i.test(account.color) ? account.color : undefined}
        footnote={note} onPress={onPress} />;
}

export function MethodStrip({ method, walletName, onPress }: { method: PaymentMethod; walletName?: string; onPress: () => void }) {
    const type = method.kind === "debit" ? "Debit card" : "UPI";
    const masked = method.kind === "debit" && /^\d{4}$/.test(method.lastFour ?? "") ? ` · •••• ${method.lastFour}` : "";
    return <Strip name={method.label} detail={type + masked} icon={method.kind === "debit" ? "credit-card-outline" : "qrcode-scan"}
        tint="stone" footnote={walletName ? `From ${walletName}` : "Funding account unavailable"} onPress={onPress} />;
}

export function statementNote(statement: CardStatement, today: string) {
    return `Statement · ${formatMoney(remainingStatement(statement), statement.currency)} ${statement.currency} · ${statementStatus(statement, today)}`;
}

export function holdingsNote(positions: InvestmentPosition[], code: CurrencyCode) {
    const active = positions.filter(item => item.units !== 0);
    if (!active.length) return undefined;
    const amounts = [...summarizeBalances([], active, code)].map(([currency, row]) =>
        `${formatMoney(row.holdings, currency)} ${currency}${row.incomplete ? " (partial)" : ""}`);
    const dates = active.map(item => item.pricedAt?.slice(0, 10))
        .filter(date => date && /^\d{4}-\d{2}-\d{2}$/.test(date)).sort();
    const date = dates.length === active.length ? dates[0] : undefined;
    return `Estimated holdings · ${amounts.join(" / ")}${date ? ` · Prices from ${formatDay(date)}` : " · Manually priced"}`;
}

function Strip({ name, detail, value, valueLabel, footnote, icon, tint, accent, onPress }: StripProps) {
    const colors = useColors();
    const styles = useStyles();
    const { width, fontScale } = useWindowDimensions();
    const stacked = width < 326 || fontScale >= 1.35;
    return <Pressable accessibilityRole="button" onPress={onPress}
        style={({ pressed }) => [styles.strip, { backgroundColor: colors.accountTints[tint] }, pressed && styles.pressed]}>
        <View style={[styles.icon, accent && { backgroundColor: accent }]} importantForAccessibility="no">
            <MaterialCommunityIcons name={icon} size={20}
                color={accent ? foregroundOnTint(accent, colors.text.primary) : colors.text.primary} />
        </View>
        <View style={styles.body}>
            <View style={[styles.main, stacked && styles.stacked]}>
                <View style={[styles.identity, !stacked && styles.horizontalIdentity]}>
                    <Text style={styles.name}>{name}</Text>
                    <Text style={styles.detail}>{detail}</Text>
                </View>
                {!!value && <View style={stacked ? styles.stackedAmount : styles.trailingAmount}>
                    <Text style={[styles.value, !stacked && styles.alignRight]}>{value}</Text>
                    {!!valueLabel && <Text style={[styles.detail, !stacked && styles.alignRight]}>{valueLabel}</Text>}
                </View>}
            </View>
            {!!footnote && <Text style={styles.note}>{footnote}</Text>}
        </View>
    </Pressable>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
    strip: { borderRadius: Shape.account, padding: Spacing.md, minHeight: 64, flexDirection: "row", alignItems: "flex-start", gap: Spacing.md },
    icon: { width: 36, height: 36, borderRadius: Shape.sm, alignItems: "center", justifyContent: "center",
        backgroundColor: colors.surface.container },
    body: { flex: 1, minWidth: 0, gap: Spacing.xs },
    main: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
    stacked: { flexDirection: "column", alignItems: "stretch", gap: Spacing.xs },
    identity: { minWidth: 0 },
    horizontalIdentity: { flex: 1 },
    name: { ...Typography.titleMedium, color: colors.text.primary },
    detail: { ...Typography.bodySmall, color: colors.text.secondary },
    trailingAmount: { maxWidth: "56%" },
    stackedAmount: { alignSelf: "flex-start" },
    alignRight: { textAlign: "right" },
    value: { ...Typography.financialValue, color: colors.text.primary },
    note: { ...Typography.bodySmall, color: colors.text.secondary },
    pressed: { opacity: 0.76 },
}));
