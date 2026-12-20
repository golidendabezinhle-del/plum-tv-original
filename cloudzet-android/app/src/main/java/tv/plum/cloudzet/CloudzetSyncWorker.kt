package tv.plum.cloudzet

import android.content.Context
import android.os.Environment
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.io.File
import java.util.concurrent.TimeUnit

internal class CloudzetSyncWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        val sd = applicationContext.getExternalFilesDirs(null).firstOrNull { dir ->
            dir != null && Environment.isExternalStorageRemovable(dir) &&
                File(dir, "PLUMTV-Cloudzet/database").let { (it.exists() || it.mkdirs()) && it.canWrite() }
        } ?: return Result.retry()
        val nativeDatabase = File(sd, "PLUMTV-Cloudzet/database/cloudzet-native.sqlite")
        val database = try { CloudzetDb(applicationContext, nativeDatabase.absolutePath) } catch (_: Exception) {
            return Result.failure()
        }
        return try {
            if (database.syncCredentials() == null) Result.success()
            else { CloudzetSync.sync(database); Result.success() }
        } catch (_: Exception) {
            Result.retry()
        } finally {
            database.close()
        }
    }
}

internal object CloudzetSyncScheduler {
    fun schedule(context: Context) {
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()
        val periodic = PeriodicWorkRequestBuilder<CloudzetSyncWorker>(15, TimeUnit.MINUTES)
            .setConstraints(constraints)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
            "cloudzet-periodic-sync", ExistingPeriodicWorkPolicy.KEEP, periodic
        )
        val immediate = OneTimeWorkRequestBuilder<CloudzetSyncWorker>()
            .setConstraints(constraints)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(
            "cloudzet-online-sync", ExistingWorkPolicy.KEEP, immediate
        )
    }
}
