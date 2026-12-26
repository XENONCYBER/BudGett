import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useAuthStore } from "./auth-store";
import { useTransactionStore, type Transaction } from "./transaction-store";
import { loadCompleteTransactionHistory } from "./transaction-history";

export function useCompleteHistory(from?: Date, to?: Date) {
    const start = from?.toISOString();
    const end = to?.toISOString();
    const key = `${start ?? ""}:${end ?? ""}`;
    const uid = useAuthStore(s => s.user?.uid);
    const recent = useTransactionStore(s => s.transactions);
    const [result, setResult] = useState<{ uid: string; key: string; entries: Transaction[] } | null>(null);
    const [error, setError] = useState(false);
    useFocusEffect(useCallback(() => {
        let active = true;
        setResult(null);
        setError(false);
        if (uid) {
            loadCompleteTransactionHistory(uid, () => active, start, end).then(entries => {
                if (active) setResult({ uid, key, entries });
            }).catch(() => {
                if (active) setError(true);
            });
        }
        return () => { active = false; };
    }, [uid, key, start, end]));
    const complete = !!uid && result?.uid === uid && result.key === key;
    return { transactions: complete ? result.entries : recent, complete, error };
}
