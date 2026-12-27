import { budgettBackendEnabled, budgettFunctions } from "@/config/backend";
import { httpsCallable } from "firebase/functions";
import { recordSettlement as recordLegacy, resolveSettlement as resolveLegacy } from "./legacy-settlement-ledger";
import type { Settlement } from "./transaction-store";
import { useSettingsStore } from "./settings-store";

export async function recordSettlement(uid: string, input: Omit<Settlement, "id">, operationId: string) {
    if (!uid) throw new Error("Sign in to record a settlement.");
    if (!budgettBackendEnabled) return recordLegacy(uid, input, operationId);
    const requested = input.status === "requested";
    const call = httpsCallable<object, { id: string }>(budgettFunctions, "recordSettlement");
    const { data } = await call({
        operationId,
        otherUid: requested ? input.payerId : input.receiverId,
        kind: requested ? "request" : "payment",
        amount: input.amount,
        currency: input.currency ?? useSettingsStore.getState().currency,
        note: input.note ?? "",
        ...(input.accountId ? { accountId: input.accountId } : {}),
        ...(input.requestId ? { requestId: input.requestId } : {}),
    });
    return data.id;
}

export async function resolveSettlement(uid: string, id: string, status: Settlement["status"]) {
    if (!uid || (status !== "completed" && status !== "rejected")) throw new Error("Invalid settlement action");
    if (!budgettBackendEnabled) return resolveLegacy(uid, id, status);
    await httpsCallable(budgettFunctions, "resolveSettlement")({ id, status });
}
