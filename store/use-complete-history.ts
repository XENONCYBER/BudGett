import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useAuthStore } from "./auth-store";
import { useTransactionStore, type Transaction } from "./transaction-store";
import { loadCompleteTransactionHistory } from "./transaction-history";
import { clearReportHistory, readReportHistory } from "./report-history-cache";

export function useCompleteHistory(from?: Date, to?: Date) {
    const start = from?.toISOString();
    const end = to?.toISOString();
    const key = `${start ?? ""}:${end ?? ""}`;
    const uid = useAuthStore(s => s.user?.uid);
    const recent = useTransactionStore(s => s.transactions);
    const [result, setResult] = useState<{ uid: string; key: string; entries: Transaction[] } | null>(null);
    const [failure, setFailure] = useState<{ uid: string; key: string }>();
    const [attempt, setAttempt] = useState(0);
    useFocusEffect(useCallback(() => {
        if (!uid) return;
        let active = true;
        setFailure(undefined);
        const read = readReportHistory(uid, key, isActive => loadCompleteTransactionHistory(uid, isActive, start, end));
        read.result.then(entries => {
            if (active && entries) setResult(previous => previous?.uid === uid && previous.key === key && previous.entries === entries
                ? previous : { uid, key, entries });
        }).catch(() => {
            if (active) setFailure({ uid, key });
        });
        return () => { active = false; read.release(); };
    }, [uid, key, start, end, attempt]));
    const saved = result?.uid === uid && result?.key === key ? result : undefined;
    const error = failure?.uid === uid && failure?.key === key;
    return { transactions: saved?.entries ?? recent, complete: !!saved && !error, error, retry: () => {
        clearReportHistory();
        setAttempt(count => count + 1);
    } };
}
