package com.budgett.app.domain

import java.time.Instant

enum class PersonKind { FRIEND, CONTACT }
data class PersonKey(val kind: PersonKind, val id: String) {
    val stable get() = "${kind.name}:$id"
}
data class Person(
    val key: PersonKey, val name: String, val username: String, val balance: Money,
    val friendshipId: String? = null, val color: String? = null, val avatarUrl: String? = null,
    val phone: String? = null, val email: String? = null,
)
data class PeopleSnapshot(
    val people: List<Person> = emptyList(), val requests: List<FriendRequest> = emptyList(),
    val loading: Boolean = true, val cached: Boolean = false, val error: String? = null,
)
data class PersonEntry(
    val id: String, val person: PersonKey, val title: String, val note: String,
    val amount: Money, val date: Instant?, val settled: Boolean, val linkedId: String?,
    val creator: String?, val direction: String, val status: String, val settlementRecord: Boolean = false,
)
data class SplitShare(val person: Person, val amount: Money)
data class ExpenseSplit(val shares: List<SplitShare>, val own: Money) {
    fun validate(total: Money) {
        require(total.minor > 0 && shares.size <= 100)
        require(shares.map { it.person.key }.distinct().size == shares.size) { "Duplicate participant." }
        require(shares.all { it.amount.minor > 0 }) { "Each share must be positive." }
        val sum = shares.fold(own.minor) { n, share -> Math.addExact(n, share.amount.minor) }
        require(own.minor >= 0 && sum == total.minor) { "Shares must add up to the expense." }
    }
    companion object {
        fun equal(total: Money, people: List<Person>): ExpenseSplit {
            require(total.minor > 0)
            val count = people.size + 1
            val base = total.minor / count
            val remainder = total.minor % count
            val own = Money(base + if (remainder > 0) 1 else 0)
            return ExpenseSplit(people.mapIndexed { i, person ->
                SplitShare(person, Money(base + if (i + 1 < remainder) 1 else 0))
            }, own).also { it.validate(total) }
        }
        fun exact(total: Money, shares: List<SplitShare>): ExpenseSplit {
            val others = shares.fold(0L) { n, s -> Math.addExact(n, s.amount.minor) }
            return ExpenseSplit(shares, Money(Math.subtractExact(total.minor, others))).also { it.validate(total) }
        }
    }
}

object PeopleMath {
    fun contribution(direction: String, amount: Money, settled: Boolean): Long {
        require(amount.minor > 0 && direction in setOf("gave", "received"))
        return if (settled) 0 else if (direction == "gave") amount.minor else -amount.minor
    }
    fun transition(direction: String, amount: Money, oldSettled: Boolean, newSettled: Boolean): Long =
        Math.subtractExact(contribution(direction, amount, newSettled), contribution(direction, amount, oldSettled))
}
