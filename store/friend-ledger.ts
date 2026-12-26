import { db } from "@/config/firebase";
import { collection, doc, FieldPath, getDocs, increment, query, where, type Transaction, type WriteBatch } from "firebase/firestore";

export async function friendshipIdFor(uid: string, otherUid: string): Promise<string> {
    const result = await getDocs(query(collection(db, "friendships"), where("users", "array-contains", uid)));
    const match = result.docs.find(d => {
        const users = d.data().users;
        return Array.isArray(users) && users.includes(otherUid);
    });
    if (!match) throw new Error("Friendship no longer exists");
    return match.id;
}

// Apply equal and opposite deltas without overwriting a concurrent balance change.
export function addFriendDelta(
    writer: WriteBatch | Transaction, friendshipId: string, uid: string, otherUid: string, delta: number,
) {
    if (!delta) return;
    const ref = doc(db, "friendships", friendshipId);
    const a = new FieldPath("balances", uid);
    const b = new FieldPath("balances", otherUid);
    if ("commit" in writer) {
        writer.update(ref, a, increment(delta), b, increment(-delta));
    } else {
        writer.update(ref, a, increment(delta), b, increment(-delta));
    }
}
