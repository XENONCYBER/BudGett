import { useRef, useState } from "react";

export function useFinanceAction() {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string>();
    const running = useRef(false);
    const run = async (work: () => Promise<void>) => {
        if (running.current) return;
        running.current = true;
        setBusy(true);
        setError(undefined);
        try { await work(); }
        catch (failure) { setError(failure instanceof Error ? failure.message : "Could not save this change."); }
        finally { running.current = false; setBusy(false); }
    };
    return { busy, error, run };
}
