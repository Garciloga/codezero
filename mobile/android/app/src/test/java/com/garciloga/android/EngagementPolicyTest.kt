package com.garciloga.android
import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate
import java.time.ZonedDateTime

class EngagementPolicyTest {
    @Test fun streakHasNoFutureOrInventedDays() {
        val today = LocalDate.parse("2026-10-25")
        assertEquals(0, EngagementPolicy.streak(setOf("2026-10-26"), today))
        assertEquals(2, EngagementPolicy.streak(setOf("2026-10-24", "2026-10-23"), today))
        assertEquals(1, EngagementPolicy.streak(setOf("2026-10-25", "2026-10-23"), today))
    }
    @Test fun nextReminderUsesLocalTimeAndMovesPastOccurrencesToTomorrow() {
        val now = ZonedDateTime.parse("2026-10-25T18:30:00-06:00[America/Mexico_City]")
        assertEquals(now.withHour(19).withMinute(0).toInstant().toEpochMilli(), EngagementPolicy.nextTime(19, 0, now))
        assertEquals(now.plusDays(1).withHour(18).withMinute(0).toInstant().toEpochMilli(), EngagementPolicy.nextTime(18, 0, now))
    }
    @Test fun permissionOptOutAndMuteEachPreventNotifications() {
        assertFalse(EngagementPolicy.allowed(false, 0, true, 100))
        assertFalse(EngagementPolicy.allowed(true, 0, false, 100))
        assertFalse(EngagementPolicy.allowed(true, 101, true, 100))
        assertTrue(EngagementPolicy.allowed(true, 100, true, 100))
        assertFalse(EngagementPolicy.answerValid(" "))
        assertFalse(EngagementPolicy.answerValid("x".repeat(2001)))
        assertTrue(EngagementPolicy.answerValid("Check the acceptance evidence"))
    }
}
