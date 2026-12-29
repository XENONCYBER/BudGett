import { GradientButton } from "@/components/ui/Button";
import { useSettingsPageStyles } from "@/components/ui/SettingsPage";
import { WalletCard } from "@/components/ui/WalletCard";
import type { Account } from "@/store/account-store";
import { walletCurrency, type CurrencyCode } from "@/store/currency";
import { useState } from "react";
import { Text, View } from "react-native";

export function WalletPicker({ label, value, wallets, currency, exclude, disabled, initiallyOpen = false, allOption, onChange }: {
    label: string;
    value: string;
    wallets: Account[];
    currency: CurrencyCode;
    exclude?: string;
    disabled?: boolean;
    initiallyOpen?: boolean;
    allOption?: string;
    onChange: (id: string) => void;
}) {
    const styles = useSettingsPageStyles();
    const [open, setOpen] = useState(initiallyOpen);
    const options = wallets.filter(wallet => wallet.id !== exclude);
    const selected = options.find(wallet => wallet.id === value);
    const choice = selected ? `${selected.name} · ${walletCurrency(selected, currency)}` :
        value ? "Account unavailable" : allOption ?? "Choose account";
    const choose = (id: string) => {
        onChange(id);
        setOpen(false);
    };

    return (
        <View style={styles.section}>
            <Text style={styles.label}>{label}</Text>
            <GradientButton size="sm" variant="secondary" disabled={disabled} accessibilityState={{ expanded: open }}
                accessibilityLabel={`${label}, ${choice}`} title={choice} onPress={() => setOpen(value => !value)} />
            {open && <View>
                {allOption && <GradientButton title={allOption} variant={value ? "secondary" : "primary"}
                    disabled={disabled} accessibilityState={{ selected: !value }} onPress={() => choose("")} />}
                {options.map(wallet => <WalletCard key={wallet.id} account={wallet} currency={currency}
                    selected={wallet.id === value} disabled={disabled} onPress={() => choose(wallet.id)} />)}
                {!options.length && !allOption && <Text style={styles.detail}>No eligible accounts.</Text>}
            </View>}
        </View>
    );
}
