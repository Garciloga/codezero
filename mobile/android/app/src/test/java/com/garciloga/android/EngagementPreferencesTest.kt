package com.garciloga.android
import android.Manifest
import android.app.Application
import android.content.Context
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import android.content.ContentProvider
import android.content.ContentValues
import android.database.MatrixCursor
import android.net.Uri
import android.provider.CalendarContract
import org.robolectric.shadows.ShadowContentResolver

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [33], application = Application::class)
class EngagementPreferencesTest {
    @Test fun calendarIsNeverQueriedWithoutBothConsentAndRuntimePermission() {
        val c = RuntimeEnvironment.getApplication() as Context
        EngagementPreferences.prefs(c).edit().clear().putBoolean("enabled", true).commit()
        assertFalse(EngagementPreferences.eventInOneHour(c))
        EngagementPreferences.prefs(c).edit().putBoolean("calendar", true).commit()
        assertFalse(EngagementPreferences.eventInOneHour(c))
    }
    @Test fun consentedCalendarQueryReadsOnlyTimesAndDeduplicatesReminders() {
        val app = RuntimeEnvironment.getApplication()
        val c = app as Context
        shadowOf(app).grantPermissions(Manifest.permission.READ_CALENDAR, Manifest.permission.POST_NOTIFICATIONS)
        var queries = 0
        val now = System.currentTimeMillis()
        val provider = object : ContentProvider() {
            override fun onCreate() = true
            override fun getType(uri: Uri): String? = null
            override fun insert(uri: Uri, values: ContentValues?): Uri? = null
            override fun delete(uri: Uri, selection: String?, args: Array<out String>?) = 0
            override fun update(uri: Uri, values: ContentValues?, selection: String?, args: Array<out String>?) = 0
            override fun query(uri: Uri, columns: Array<out String>?, selection: String?, args: Array<out String>?, sort: String?): MatrixCursor {
                queries++
                assertArrayEquals(arrayOf(CalendarContract.Instances.BEGIN, CalendarContract.Instances.ALL_DAY), columns)
                return MatrixCursor(columns!!).apply { addRow(arrayOf(now + 3600000L, 0)) }
            }
        }
        ShadowContentResolver.registerProviderInternal(CalendarContract.AUTHORITY, provider)
        EngagementPreferences.prefs(c).edit().clear().putBoolean("enabled", true).commit()
        assertFalse(EngagementPreferences.eventInOneHour(c, now)); assertEquals(0, queries)
        EngagementPreferences.prefs(c).edit().putBoolean("calendar", true).commit()
        assertTrue(EngagementPreferences.eventInOneHour(c, now)); assertEquals(1, queries)
        assertFalse(EngagementPreferences.eventInOneHour(c, now)); assertEquals(2, queries)
    }
    @Test fun mutingAndDisablingGateTheActualReceiverPreferences() {
        val c = RuntimeEnvironment.getApplication() as Context
        shadowOf(RuntimeEnvironment.getApplication()).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        EngagementPreferences.prefs(c).edit().clear().putBoolean("enabled", true).commit()
        assertTrue(EngagementPreferences.allowed(c))
        EngagementPreferences.prefs(c).edit().putLong("mutedUntil", System.currentTimeMillis() + 100000).commit()
        assertFalse(EngagementPreferences.allowed(c))
        EngagementPreferences.prefs(c).edit().putLong("mutedUntil", 0).putBoolean("enabled", false).commit()
        assertFalse(EngagementPreferences.allowed(c))
    }
}
