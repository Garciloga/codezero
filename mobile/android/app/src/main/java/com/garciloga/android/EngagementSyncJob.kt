package com.garciloga.android

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context

/** Persistent connectivity job; reads the existing WebView session, never stores a second credential. */
class EngagementSyncJob : JobService() {
    private var current: JobParameters? = null
    override fun onStartJob(params: JobParameters): Boolean {
        current = params
        EngagementSync.run(this) { ok ->
            android.os.Handler(mainLooper).post { if (current === params) { current = null; jobFinished(params, !ok) } }
        }
        return true
    }
    override fun onStopJob(params: JobParameters): Boolean { if (current === params) current = null; return true }
    companion object {
        private const val ID = 6103
        fun schedule(c: Context) {
            c.getSystemService(JobScheduler::class.java).schedule(JobInfo.Builder(ID, ComponentName(c, EngagementSyncJob::class.java))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true)
                .setBackoffCriteria(30000, JobInfo.BACKOFF_POLICY_EXPONENTIAL).build())
        }
        fun cancel(c: Context) { c.getSystemService(JobScheduler::class.java).cancel(ID) }
    }
}
