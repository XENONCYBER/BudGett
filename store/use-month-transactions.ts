import { db } from "@/config/firebase";
import { collection, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useAuthStore } from "./auth-store";
import { mapSettlement, watchTransactions, type Settlement, type Transaction } from "./transaction-store";

export function useMonthTransactions(month: Date, includeSettlements = false) {
    const uid = useAuthStore(s => s.user?.uid);
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    const start = new Date(year, monthIndex, 1).toISOString();
    const end = new Date(year, monthIndex + 1, 1).toISOString();
    const [result, setResult] = useState<{ uid: string; start: string; entries: Transaction[]; complete: boolean }>();
    const [payments, setPayments] = useState<{ uid: string; start: string; entries: Settlement[]; complete: boolean }>();
    const [error, setError] = useState(false);

    useFocusEffect(useCallback(() => {
        if (!uid) return;
        setError(false);
        const onError = () => setError(true);
        const stopTransactions = watchTransactions(uid, { start, end }, (entries, complete) => setResult({ uid, start, entries, complete }), onError);
        const stopSettlements = includeSettlements ? onSnapshot(query(collection(db, "settlements"),
            where("users", "array-contains", uid), where("timestamp", ">=", start),
            where("timestamp", "<", end), orderBy("timestamp", "desc")),
            { includeMetadataChanges: true }, snapshot => setPayments(previous => ({
                uid, start, entries: snapshot.docs.map(mapSettlement),
                complete: !snapshot.metadata.fromCache || (previous?.uid === uid && previous.start === start && previous.complete),
            })), onError) : undefined;
        return () => {
            stopTransactions();
            stopSettlements?.();
        };
    }, [uid, start, end, includeSettlements]));

    const transactions = result && result.uid === uid && result.start === start ? result.entries : undefined;
    const settlements = payments && payments.uid === uid && payments.start === start ? payments.entries : undefined;
    const complete = !!transactions && !!result?.complete && (!includeSettlements || (!!settlements && !!payments?.complete));
    return { transactions, settlements, complete, error };
}
