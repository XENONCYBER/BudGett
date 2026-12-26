package com.budgett.app.data.people

import com.budgett.app.domain.*
import com.budgett.app.data.firebase.LegacyMappers
import com.google.firebase.firestore.*
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.tasks.await
import java.time.Instant
import java.time.format.DateTimeFormatterBuilder

data class EntryPage(val entries: List<PersonEntry>, val next: DocumentSnapshot?)

class PeopleRepository(private val db: FirebaseFirestore) {
    private val iso = DateTimeFormatterBuilder().appendInstant(3).toFormatter()
    private fun now() = iso.format(Instant.now())
    private fun watch(query: Query): Flow<Pair<List<DocumentSnapshot>, Boolean>> = callbackFlow {
        val listener = query.addSnapshotListener(MetadataChanges.INCLUDE) { snap, error ->
            if (error != null) close(error)
            else if (snap != null) trySend(snap.documents to snap.metadata.isFromCache)
        }
        awaitClose { listener.remove() }
    }
    fun observe(uid: String): Flow<PeopleSnapshot> {
        val profiles = mutableMapOf<String, Person>()
        val contacts = watch(db.collection("contacts").whereEqualTo("userId", uid))
        val friends = watch(db.collection("friendships").whereArrayContains("users", uid)).map { (docs, cached) ->
            val people = docs.mapNotNull { doc ->
                val friendship = LegacyMappers.friendship(doc.id, doc.data.orEmpty())
                val other = friendship.users.firstOrNull { it != uid } ?: return@mapNotNull null
                val profile = profiles[other] ?: runCatching {
                    val p = db.collection("users").document(other).get().await()
                    val data = LegacyMappers.profile(other, p.data.orEmpty())
                    Person(PersonKey(PersonKind.FRIEND, other), data.displayName.ifBlank { other }, data.username,
                        Money(0), color = data.avatarColor, avatarUrl = data.avatarUrl).also { profiles[other] = it }
                }.getOrNull() ?: Person(PersonKey(PersonKind.FRIEND, other), other, "", Money(0))
                profile.copy(balance = friendship.balances[uid] ?: Money(0), friendshipId = doc.id)
            }
            people to cached
        }
        val incoming = watch(db.collection("friendRequests").whereEqualTo("toUid", uid).whereEqualTo("status", "pending"))
        val outgoing = watch(db.collection("friendRequests").whereEqualTo("fromUid", uid).whereEqualTo("status", "pending"))
        return combine(contacts, friends, incoming, outgoing) { c, f, i, o ->
            val local = c.first.map { doc ->
                val contact = LegacyMappers.contact(doc.id, doc.data.orEmpty())
                Person(PersonKey(PersonKind.CONTACT, contact.id), contact.name, "", contact.balance,
                    color = contact.avatarColor, phone = contact.phone, email = contact.email)
            }
            PeopleSnapshot((f.first + local).sortedBy { it.name.lowercase() },
                (i.first + o.first).distinctBy { it.id }.map { LegacyMappers.friendRequest(it.id, it.data.orEmpty()) },
                loading = false, cached = c.second || f.second || i.second || o.second)
        }
    }
    suspend fun search(uid: String, prefix: String): List<Person> {
        val q = prefix.trim().lowercase()
        if (q.length < 2) return emptyList()
        return db.collection("users").orderBy("username").startAt(q).endAt(q + "\uf8ff").limit(20)
            .get(Source.SERVER).await().documents.filter { it.id != uid }.map {
                val p = LegacyMappers.profile(it.id, it.data.orEmpty())
                Person(PersonKey(PersonKind.FRIEND, p.uid), p.displayName, p.username, Money(0),
                    color = p.avatarColor, avatarUrl = p.avatarUrl)
            }
    }
    private fun pair(a: String, b: String) = listOf(a, b).sorted().joinToString(":") { java.net.URLEncoder.encode(it, "UTF-8") }
    suspend fun request(uid: String, username: String, name: String, target: Person) {
        val other = target.key.id
        require(target.key.kind == PersonKind.FRIEND && other != uid)
        val existing = db.collection("friendships").whereArrayContains("users", uid).get(Source.SERVER).await()
        require(existing.documents.none { (it.get("users") as? List<*>)?.contains(other) == true }) { "Already friends." }
        val previous = db.collection("friendRequests").whereEqualTo("fromUid", uid)
            .whereEqualTo("status", "pending").get(Source.SERVER).await()
        if (previous.documents.any { it.getString("toUid") == other }) return
        val id = listOf(uid, other).joinToString(":") { java.net.URLEncoder.encode(it, "UTF-8") }
        db.runTransaction { tx ->
            val ref = db.collection("friendRequests").document(id)
            val snap = tx.get(ref)
            if (!snap.exists() || snap.getString("status") != "pending") tx.set(ref, mapOf(
                "fromUid" to uid, "fromUsername" to username, "fromDisplayName" to name,
                "toUid" to other, "toUsername" to target.username, "status" to "pending", "createdAt" to now()))
            Unit
        }.await()
    }
    suspend fun respond(uid: String, request: FriendRequest, accept: Boolean) {
        val existing = db.collection("friendships").whereArrayContains("users", uid).get(Source.SERVER).await()
            .documents.firstOrNull { (it.get("users") as? List<*>)?.contains(request.fromUid) == true }?.id
        db.runTransaction { tx ->
            val req = db.collection("friendRequests").document(request.id)
            val friendship = db.collection("friendships").document(existing ?: pair(uid, request.fromUid))
            val r = tx.get(req)
            val f = tx.get(friendship)
            require(r.exists() && r.getString("toUid") == uid && r.getString("fromUid") == request.fromUid) { "Request unavailable." }
            if (r.getString("status") == "pending") {
                if (accept && !f.exists()) tx.set(friendship, mapOf("users" to listOf(uid, request.fromUid),
                    "balances" to mapOf(uid to 0, request.fromUid to 0), "createdAt" to now()))
                tx.update(req, "status", if (accept) "accepted" else "rejected")
            }
            Unit
        }.await()
    }
    suspend fun saveContact(uid: String, id: String, name: String, phone: String, email: String, creating: Boolean) {
        require(name.trim().isNotEmpty()) { "Enter a contact name." }
        require(email.isBlank() || android.util.Patterns.EMAIL_ADDRESS.matcher(email.trim()).matches()) { "Enter a valid email." }
        db.runTransaction { tx ->
            val ref = db.collection("contacts").document(id)
            val old = tx.get(ref)
            require(creating || old.exists()) { "Contact no longer exists." }
            if (old.exists()) require(old.getString("userId") == uid) { "Contact unavailable." }
            val values = mapOf("name" to name.trim(), "phone" to phone.trim(), "email" to email.trim(), "updatedAt" to now())
            if (old.exists()) tx.update(ref, values)
            else tx.set(ref, values + mapOf("userId" to uid, "balance" to 0,
                "avatarColor" to listOf("#A6D48E", "#D0BCFF", "#A9C7FF", "#FFB68F").random(), "createdAt" to now()))
            Unit
        }.await()
    }
    suspend fun remove(uid: String, person: Person) {
        if (person.key.kind == PersonKind.FRIEND) {
            val shared = db.collection("sharedTransactions").whereArrayContains("users", uid).get(Source.SERVER).await()
            require(shared.documents.none {
                val s = LegacyMappers.sharedTransaction(it.id, it.data.orEmpty())
                (!s.settled || s.linkedTransactionId != null) && (s.creatorUid == person.key.id || s.participantUid == person.key.id)
            }) { "Resolve outstanding and linked shared entries before removing this friend." }
            db.runTransaction { tx ->
                val ref = db.collection("friendships").document(requireNotNull(person.friendshipId))
                val s = tx.get(ref)
                if (s.exists()) {
                    require((s.get("users") as? List<*>)?.contains(uid) == true)
                    require((LegacyMappers.friendship(s.id, s.data.orEmpty()).balances[uid]?.minor ?: 0L) == 0L) { "Settle the balance first." }
                    tx.delete(ref)
                }
                Unit
            }.await()
        } else {
            val entries = db.collection("contactTransactions").whereEqualTo("userId", uid)
                .whereEqualTo("contactId", person.key.id).limit(201).get(Source.SERVER).await().documents
            require(entries.size <= 200) { "Contact has too many entries to remove together." }
            db.runTransaction { tx ->
                val ref = db.collection("contacts").document(person.key.id)
                val c = tx.get(ref)
                val history = entries.map { tx.get(it.reference) }
                if (c.exists()) {
                    require(c.getString("userId") == uid && Money.fromMajor(c.get("balance") as? Number ?: 0).minor == 0L) { "Settle the contact balance first." }
                    require(history.none { it.getString("linkedTransactionId") != null }) { "Contact has linked transactions." }
                    history.forEach { tx.delete(it.reference) }
                    tx.delete(ref)
                }
                Unit
            }.await()
        }
    }
    fun entryChanges(uid: String, person: PersonKey): Flow<Int> {
        val query = if (person.kind == PersonKind.CONTACT) db.collection("contactTransactions")
            .whereEqualTo("userId", uid).whereEqualTo("contactId", person.id)
            .orderBy("date", Query.Direction.DESCENDING).limit(75)
        else db.collection("sharedTransactions").whereArrayContains("users", uid)
            .orderBy("createdAt", Query.Direction.DESCENDING).limit(75)
        return watch(query).map { (docs, _) -> docs.filter { doc ->
            person.kind == PersonKind.CONTACT || doc.getString("creatorUid") == person.id ||
                doc.getString("participantUid") == person.id
        }.map { it.id to it.data }.hashCode() }.distinctUntilChanged()
    }

    suspend fun entries(uid: String, person: PersonKey, cursor: DocumentSnapshot? = null): EntryPage {
        val contact = person.kind == PersonKind.CONTACT
        var q: Query = if (contact) db.collection("contactTransactions").whereEqualTo("userId", uid)
            .whereEqualTo("contactId", person.id).orderBy("date", Query.Direction.DESCENDING)
        else db.collection("sharedTransactions").whereArrayContains("users", uid).orderBy("createdAt", Query.Direction.DESCENDING)
        var last = cursor
        val result = mutableListOf<PersonEntry>()
        do {
            val page = (last?.let { q.startAfter(it) } ?: q).limit(75).get(Source.SERVER).await()
            page.documents.forEach { doc ->
                if (contact) {
                    val e = LegacyMappers.contactTransaction(doc.id, doc.data.orEmpty())
                    result += PersonEntry(e.id, person, e.description, e.note.orEmpty(), e.amount, e.date, e.settled,
                        e.linkedTransactionId, uid, e.type, if (e.settled) "settled" else "active",
                        doc.getString("entryKind") == "settlement" || (e.settled && e.description == "Settlement" && e.linkedTransactionId == null))
                } else {
                    val e = LegacyMappers.sharedTransaction(doc.id, doc.data.orEmpty())
                    val other = if (e.creatorUid == uid) e.participantUid else e.creatorUid
                    if (other == person.id) result += PersonEntry(e.id, person, e.title, e.note.orEmpty(),
                        e.participantAmount, e.createdAt, e.settled, e.linkedTransactionId, e.creatorUid,
                        if (e.creatorUid == uid) "gave" else "received", e.status)
                }
            }
            last = page.documents.lastOrNull()
            if (page.size() < 75) return EntryPage(result, null)
        } while (result.size < 50 && last != null)
        return EntryPage(result, last)
    }
    private fun money(doc: DocumentSnapshot, field: String): Money =
        Money.fromMajor(doc.get(field) as? Number ?: error("Amount unavailable."))
    private fun friendBalances(doc: DocumentSnapshot, uid: String, other: String): Map<String, Any> {
        val users = doc.get("users") as? List<*>
        require(doc.exists() && users?.contains(uid) == true && users?.contains(other) == true) { "Friendship unavailable." }
        @Suppress("UNCHECKED_CAST")
        return (doc.get("balances") as? Map<String, Any>).orEmpty()
    }
    private fun adjustFriend(tx: Transaction, doc: DocumentSnapshot, uid: String, other: String, delta: Long) {
        val balances = friendBalances(doc, uid, other).toMutableMap()
        val a = Money.fromMajor(balances[uid] as? Number ?: 0).minor
        val b = Money.fromMajor(balances[other] as? Number ?: 0).minor
        balances[uid] = Money(Math.addExact(a, delta)).toMajor()
        balances[other] = Money(Math.subtractExact(b, delta)).toMajor()
        if (delta != 0L) tx.update(doc.reference, "balances", balances)
    }
    private suspend fun friendship(uid: String, other: String): String =
        db.collection("friendships").whereArrayContains("users", uid).get(Source.SERVER).await()
            .documents.firstOrNull { (it.get("users") as? List<*>)?.contains(other) == true }?.id
            ?: error("Friendship unavailable.")

    suspend fun addContactEntry(uid: String, contact: String, id: String, direction: String, amount: Money,
        title: String, note: String) {
        require(title.isNotBlank())
        val delta = PeopleMath.contribution(direction, amount, false)
        db.runTransaction { tx ->
            val ref = db.collection("contactTransactions").document(id)
            val existing = tx.get(ref)
            val c = tx.get(db.collection("contacts").document(contact))
            require(c.exists() && c.getString("userId") == uid) { "Contact unavailable." }
            if (!existing.exists()) {
                tx.set(ref, mapOf("userId" to uid, "contactId" to contact, "type" to direction,
                    "amount" to amount.toMajor(), "description" to title.trim(), "note" to note.trim(),
                    "date" to now(), "settled" to false))
                tx.update(c.reference, mapOf("balance" to Money(Math.addExact(money(c, "balance").minor, delta)).toMajor(),
                    "updatedAt" to now()))
            } else require(existing.getString("userId") == uid && existing.getString("contactId") == contact &&
                money(existing, "amount") == amount && existing.getString("type") == direction &&
                existing.getString("description") == title.trim()) {
                "This entry was already saved with different values."
            }
            Unit
        }.await()
    }

    suspend fun settleContact(uid: String, contact: String, operation: String, amount: Money) {
        require(amount.minor > 0)
        db.runTransaction { tx ->
            val entry = db.collection("contactTransactions").document(operation)
            val old = tx.get(entry)
            val c = tx.get(db.collection("contacts").document(contact))
            require(c.exists() && c.getString("userId") == uid) { "Contact unavailable." }
            if (!old.exists()) {
                val balance = money(c, "balance").minor
                require(balance != 0L && amount.minor <= kotlin.math.abs(balance)) { "Amount exceeds the outstanding balance." }
                val delta = if (balance > 0) -amount.minor else amount.minor
                tx.set(entry, mapOf("userId" to uid, "contactId" to contact,
                    "type" to if (balance > 0) "received" else "gave", "amount" to amount.toMajor(),
                    "description" to "Contact payment", "entryKind" to "contact_payment", "date" to now(), "settled" to false))
                tx.update(c.reference, mapOf("balance" to Money(Math.addExact(balance, delta)).toMajor(), "updatedAt" to now()))
            } else require(old.getString("userId") == uid && old.getString("contactId") == contact &&
                old.getString("entryKind") == "contact_payment" && money(old, "amount") == amount)
            Unit
        }.await()
    }

    enum class Change { SETTLE, RESTORE, DELETE, EDIT, APPROVE }
    suspend fun changeEntries(uid: String, person: Person, ids: List<String>, change: Change,
        direction: String? = null, amount: Money? = null, title: String? = null, note: String? = null) {
        val unique = ids.distinct()
        require(unique.isNotEmpty() && unique.size <= 100) { "Select up to 100 entries." }
        require(change != Change.EDIT || unique.size == 1)
        val contact = person.key.kind == PersonKind.CONTACT
        val other = person.key.id
        val target = if (contact) db.collection("contacts").document(other)
            else db.collection("friendships").document(person.friendshipId ?: friendship(uid, other))
        val collection = db.collection(if (contact) "contactTransactions" else "sharedTransactions")
        db.runTransaction { tx ->
            val personDoc = tx.get(target)
            val entries = unique.map { tx.get(collection.document(it)) }
            if (contact) require(personDoc.exists() && personDoc.getString("userId") == uid) { "Contact unavailable." }
            else friendBalances(personDoc, uid, other)
            var delta = 0L
            val writes = mutableListOf<Pair<DocumentSnapshot, Map<String, Any>?>>()
            entries.forEach { entry ->
                require(entry.exists()) { "Entry no longer exists." }
                val old = entry.data.orEmpty()
                val settled = old["settled"] == true
                require(!contact || old["entryKind"] != "settlement" &&
                    !(settled && old["description"] == "Settlement" && old["linkedTransactionId"] == null)) {
                    "Settlement records cannot be changed here."
                }
                val linked = old["linkedTransactionId"] as? String
                val creator = old["creatorUid"] as? String
                if (contact) require(old["userId"] == uid && old["contactId"] == other)
                else require((creator == uid && old["participantUid"] == other) ||
                    (creator == other && old["participantUid"] == uid)) { "Entry unavailable." }
                if (!contact && change in setOf(Change.DELETE, Change.EDIT))
                    require(creator == uid) { "Only the creator can change this entry." }
                if (linked != null && change in setOf(Change.DELETE, Change.EDIT))
                    error("Change linked entries through the original transaction.")
                val stored = if (contact) money(entry, "amount") else money(entry, "participantAmount")
                val raw = Money(kotlin.math.abs(stored.minor))
                val dir = if (contact) (old["type"] as? String ?: if (stored.minor < 0) "received" else "gave")
                    else if (creator == uid) "gave" else "received"
                val before = PeopleMath.contribution(dir, raw, settled)
                var after = before
                val update = mutableMapOf<String, Any>()
                when (change) {
                    Change.SETTLE, Change.RESTORE -> {
                        val next = change == Change.SETTLE
                        after = PeopleMath.contribution(dir, raw, next)
                        if (settled != next) update["settled"] = next
                    }
                    Change.DELETE -> after = 0
                    Change.APPROVE -> {
                        require(!contact && old["participantUid"] == uid)
                        if (old["status"] == "pending") update["status"] = "approved"
                    }
                    Change.EDIT -> {
                        val nextAmount = amount ?: raw
                        val nextDir = if (contact) direction ?: dir else dir
                        require(title == null || title.isNotBlank())
                        after = PeopleMath.contribution(nextDir, nextAmount, settled)
                        if (contact) {
                            update["amount"] = nextAmount.toMajor(); update["type"] = nextDir
                            title?.let { update["description"] = it.trim() }
                        } else {
                            update["participantAmount"] = nextAmount.toMajor()
                            title?.let { update["title"] = it.trim() }
                        }
                        note?.let { update["note"] = it.trim() }
                    }
                }
                delta = Math.addExact(delta, Math.subtractExact(after, before))
                if (change == Change.DELETE) writes += entry to null
                else if (update.isNotEmpty()) writes += entry to update
            }
            writes.forEach { (entry, update) -> if (update == null) tx.delete(entry.reference) else tx.update(entry.reference, update) }
            if (delta != 0L) {
                if (contact) tx.update(target, mapOf("balance" to Money(Math.addExact(money(personDoc, "balance").minor, delta)).toMajor(),
                    "updatedAt" to now()))
                else adjustFriend(tx, personDoc, uid, other, delta)
            }
            Unit
        }.await()
    }

    suspend fun createSplit(uid: String, name: String, id: String, draft: PersonalDraft, split: ExpenseSplit) {
        draft.validate(); require(draft.type == EntryType.EXPENSE); split.validate(draft.amount)
        require(split.shares.isNotEmpty())
        db.runTransaction { tx ->
            val main = db.collection("transactions").document(id)
            val old = tx.get(main)
            if (old.exists()) {
                require(old.getString("createdBy") == uid && old.getString("creationOperationId") == id &&
                    old.getString("title") == draft.title.trim() && money(old, "amount") == draft.type.signed(draft.amount) &&
                    old.getString("accountId") == draft.accountId && old.getString("category") == draft.category &&
                    old.getString("note").orEmpty() == draft.note.trim()) {
                    "This operation was already saved with different values."
                }
            } else {
                val account = tx.get(db.collection("accounts").document(draft.accountId))
                require(account.exists() && account.getString("userId") == uid) { "Account unavailable." }
                val targets = split.shares.map { share ->
                    val p = share.person
                    if (p.key.kind == PersonKind.CONTACT) tx.get(db.collection("contacts").document(p.key.id))
                        .also { require(it.exists() && it.getString("userId") == uid) { "Contact unavailable." } }
                    else tx.get(db.collection("friendships").document(requireNotNull(p.friendshipId)))
                        .also { friendBalances(it, uid, p.key.id) }
                }
                val now = now()
                val participants = split.shares.map { s -> mapOf("uid" to s.person.key.id,
                    "displayName" to s.person.name, "username" to s.person.username,
                    "amount" to s.amount.toMajor(), "status" to "active") }
                val friends = split.shares.filter { it.person.key.kind == PersonKind.FRIEND }.map { it.person.key.id }
                tx.set(main, mapOf("title" to draft.title.trim(), "amount" to draft.type.signed(draft.amount).toMajor(),
                    "category" to draft.category, "date" to iso.format(draft.date), "createdBy" to uid,
                    "createdByName" to name, "type" to "expense", "accountId" to draft.accountId,
                    "note" to draft.note.trim(), "participants" to participants, "users" to (listOf(uid) + friends),
                    "version" to 1, "createdAt" to now, "updatedAt" to now, "creationOperationId" to id))
                tx.update(account.reference, mapOf("balance" to Money(Math.subtractExact(money(account, "balance").minor,
                    draft.amount.minor)).toMajor(), "ledgerRevision" to ((account.getLong("ledgerRevision") ?: 0) + 1)))
                split.shares.forEachIndexed { index, share ->
                    val p = share.person
                    val target = targets[index]
                    if (p.key.kind == PersonKind.CONTACT) {
                        val ref = db.collection("contactTransactions").document("${id}_c_$index")
                        tx.set(ref, mapOf("userId" to uid, "contactId" to p.key.id, "type" to "gave",
                            "amount" to share.amount.toMajor(), "description" to draft.title.trim(), "note" to draft.note.trim(),
                            "date" to now, "settled" to false, "linkedTransactionId" to id))
                        tx.update(target.reference, mapOf("balance" to Money(Math.addExact(money(target, "balance").minor,
                            share.amount.minor)).toMajor(), "updatedAt" to now))
                    } else {
                        val ref = db.collection("sharedTransactions").document("${id}_f_$index")
                        tx.set(ref, mapOf("title" to draft.title.trim(), "category" to draft.category, "note" to draft.note.trim(),
                            "creatorUid" to uid, "creatorName" to name, "participantUid" to p.key.id,
                            "participantName" to p.name, "participantAmount" to share.amount.toMajor(),
                            "amount" to draft.amount.toMajor(), "creatorAmount" to split.own.toMajor(),
                            "linkedTransactionId" to id, "users" to listOf(uid, p.key.id), "status" to "pending",
                            "autoApproved" to false, "settled" to false, "createdAt" to now,
                            "expiresAt" to iso.format(Instant.now().plusSeconds(15 * 86400L))))
                        adjustFriend(tx, target, uid, p.key.id, share.amount.minor)
                    }
                }
            }
            Unit
        }.await()
    }

    /** Change one linked share and the payer remainder without changing the account cash flow. */
    suspend fun changeLinkedShare(uid: String, person: Person, entry: PersonEntry, amount: Money, operation: String) {
        require(amount.minor > 0)
        val parentId = entry.linkedId ?: error("Original expense unavailable.")
        val contacts = db.collection("contactTransactions").whereEqualTo("userId", uid)
            .whereEqualTo("linkedTransactionId", parentId).get(Source.SERVER).await().documents
        val shared = db.collection("sharedTransactions").whereEqualTo("creatorUid", uid)
            .whereEqualTo("linkedTransactionId", parentId).get(Source.SERVER).await().documents
        val refs = contacts + shared
        require(refs.size in 1..100 && refs.any { it.id == entry.id }) { "Linked records unavailable." }
        val contact = person.key.kind == PersonKind.CONTACT
        val target = if (contact) db.collection("contacts").document(person.key.id)
            else db.collection("friendships").document(person.friendshipId ?: friendship(uid, person.key.id))
        db.runTransaction { tx ->
            val parent = tx.get(db.collection("transactions").document(parentId))
            val links = refs.map { tx.get(it.reference) }
            val balance = tx.get(target)
            require(parent.exists() && parent.getString("createdBy") == uid && links.all { it.exists() })
            val selected = links.first { it.id == entry.id && it.reference.parent.id ==
                (if (contact) "contactTransactions" else "sharedTransactions") }
            val field = if (contact) "amount" else "participantAmount"
            if (parent.getString("lastOperationId") == operation) {
                require(money(selected, field) == amount) { "The previous change was already saved." }
            } else {
                require(selected.getBoolean("settled") != true) { "Restore this share before editing it." }
                if (contact) require(selected.getString("contactId") == person.key.id &&
                    selected.getString("type") == "gave" && balance.getString("userId") == uid)
                else {
                    require(selected.getString("creatorUid") == uid && selected.getString("participantUid") == person.key.id)
                    friendBalances(balance, uid, person.key.id)
                }
                val old = money(selected, field)
                require(old == entry.amount) { "Share changed. Reopen it." }
                @Suppress("UNCHECKED_CAST")
                val participants = (parent.get("participants") as? List<Map<String, Any>>).orEmpty()
                require(participants.size == links.size && participants.count { it["uid"] == person.key.id } == 1) {
                    "Linked records require reconciliation."
                }
                val updated = participants.map { p -> if (p["uid"] == person.key.id) p + ("amount" to amount.toMajor()) else p }
                val total = kotlin.math.abs(money(parent, "amount").minor)
                val others = updated.fold(0L) { n, p ->
                    Math.addExact(n, Money.fromMajor(p["amount"] as? Number ?: error("Invalid share.")).minor)
                }
                require(others <= total) { "Shares exceed the expense." }
                val delta = Math.subtractExact(amount.minor, old.minor)
                tx.update(parent.reference, mapOf("participants" to updated, "version" to ((parent.getLong("version") ?: 1) + 1),
                    "updatedAt" to now(), "lastOperationId" to operation))
                tx.update(selected.reference, field, amount.toMajor())
                links.filter { it.reference.parent.id == "sharedTransactions" }.forEach {
                    tx.update(it.reference, "creatorAmount", Money(total - others).toMajor())
                }
                if (contact) tx.update(target, mapOf("balance" to Money(Math.addExact(money(balance, "balance").minor, delta)).toMajor(),
                    "updatedAt" to now()))
                else adjustFriend(tx, balance, uid, person.key.id, delta)
            }
            Unit
        }.await()
    }

    /** Parent edits keep all linked descriptions in sync. Financial split changes require recreation. */
    suspend fun changeParent(uid: String, original: PersonalTransaction, draft: PersonalDraft? = null, operation: String = "") {
        val id = original.id
        val initial = db.collection("transactions").document(id).get(Source.SERVER).await()
        if (!initial.exists() && draft == null) return
        if (draft != null && operation.isNotEmpty() && initial.getString("lastOperationId") == operation) {
            require(initial.getString("title") == draft.title.trim() && initial.getString("category") == draft.category &&
                initial.getString("note").orEmpty() == draft.note.trim()) { "The previous edit was already saved." }
            return
        }
        val contacts = db.collection("contactTransactions").whereEqualTo("userId", uid)
            .whereEqualTo("linkedTransactionId", id).get(Source.SERVER).await().documents
        val shared = db.collection("sharedTransactions").whereEqualTo("creatorUid", uid)
            .whereEqualTo("linkedTransactionId", id).get(Source.SERVER).await().documents
        require(contacts.size + shared.size == original.participants.size && contacts.size + shared.size <= 100) {
            "Linked records are incomplete. Reconcile this transaction before changing it."
        }
        val friends = mutableMapOf<String, String>()
        if (draft == null) for (s in shared) {
            val other = s.getString("participantUid") ?: error("Friend unavailable.")
            if (other !in friends) friends[other] = friendship(uid, other)
        }
        if (draft != null) {
            draft.validate()
            require(draft.type.wire == original.type && draft.type.signed(draft.amount) == original.amount &&
                draft.accountId == original.accountId) { "Split amounts and accounts cannot be changed. Restore and recreate the expense." }
        }
        db.runTransaction { tx ->
            val main = tx.get(db.collection("transactions").document(id))
            val links = (contacts + shared).map { tx.get(it.reference) }
            require(main.exists() && main.getString("createdBy") == uid &&
                (main.getLong("version") ?: 1L) == original.version.toLong()) { "Transaction changed. Reopen it." }
            require(money(main, "amount") == original.amount && main.getString("accountId") == original.accountId) {
                "Transaction changed. Reopen it."
            }
            require(links.all { it.exists() }) { "Linked records changed. Reopen the transaction." }
            if (draft != null) {
                tx.update(main.reference, mapOf("title" to draft.title.trim(), "category" to draft.category,
                    "note" to draft.note.trim(), "version" to original.version + 1, "updatedAt" to now(),
                    "lastOperationId" to operation))
                links.forEach { link ->
                    val fields = if (link.reference.parent.id == "contactTransactions")
                        mapOf("description" to draft.title.trim(), "note" to draft.note.trim())
                    else mapOf("title" to draft.title.trim(), "note" to draft.note.trim(), "category" to draft.category)
                    tx.update(link.reference, fields)
                }
            } else {
                require(links.none { it.getBoolean("settled") == true }) { "Restore settled linked entries before deleting." }
                val account = tx.get(db.collection("accounts").document(original.accountId))
                require(account.exists() && account.getString("userId") == uid) { "Account unavailable." }
                val targets = links.map { link ->
                    if (link.reference.parent.id == "contactTransactions") {
                        val c = tx.get(db.collection("contacts").document(link.getString("contactId") ?: error("Contact unavailable.")))
                        require(c.exists() && c.getString("userId") == uid); c
                    } else {
                        val other = link.getString("participantUid") ?: error("Friend unavailable.")
                        tx.get(db.collection("friendships").document(friends.getValue(other)))
                            .also { friendBalances(it, uid, other) }
                    }
                }
                require(targets.map { it.reference.path }.distinct().size == targets.size) {
                    "Duplicate linked targets require reconciliation."
                }
                val accountBalance = money(account, "balance").minor
                tx.update(account.reference, mapOf("balance" to Money(Math.subtractExact(accountBalance, original.amount.minor)).toMajor(),
                    "ledgerRevision" to ((account.getLong("ledgerRevision") ?: 0) + 1)))
                links.forEachIndexed { i, link ->
                    val target = targets[i]
                    if (link.reference.parent.id == "contactTransactions") {
                        val e = LegacyMappers.contactTransaction(link.id, link.data.orEmpty())
                        val delta = PeopleMath.contribution(e.type, e.amount, false)
                        tx.update(target.reference, mapOf("balance" to Money(Math.subtractExact(money(target, "balance").minor, delta)).toMajor(),
                            "updatedAt" to now()))
                    } else {
                        val other = link.getString("participantUid")!!
                        adjustFriend(tx, target, uid, other, -money(link, "participantAmount").minor)
                    }
                    tx.delete(link.reference)
                }
                tx.delete(main.reference)
            }
            Unit
        }.await()
    }
}
