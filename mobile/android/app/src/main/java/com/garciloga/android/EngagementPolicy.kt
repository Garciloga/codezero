package com.garciloga.android

import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime

/** Pure policy, shared by the screen, widget and alarm receiver. Study activity is not a grade. */
object EngagementPolicy {
    fun streak(days: Set<String>, today: LocalDate = LocalDate.now()): Int {
        var day = if (days.contains(today.toString())) today else today.minusDays(1)
        var count = 0
        while (days.contains(day.toString())) { count++; day = day.minusDays(1) }
        return count
    }
    fun nextTime(hour: Int, minute: Int, now: ZonedDateTime = ZonedDateTime.now()): Long {
        require(hour in 0..23 && minute in 0..59)
        var at = now.withHour(hour).withMinute(minute).withSecond(0).withNano(0)
        if (!at.isAfter(now)) at = at.plusDays(1)
        return at.toInstant().toEpochMilli()
    }
    fun allowed(enabled: Boolean, mutedUntil: Long, permission: Boolean, now: Long) = enabled && permission && now >= mutedUntil
    fun answerValid(answer: String) = answer.isNotBlank() && answer.length <= 2000
}
