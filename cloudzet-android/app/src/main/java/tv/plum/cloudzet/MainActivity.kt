package tv.plum.cloudzet

import android.app.Activity
import android.app.AlertDialog
import android.os.Bundle
import android.os.Environment
import android.graphics.Color
import android.graphics.Typeface
import android.view.View
import android.widget.*
import android.util.TypedValue
import java.io.File
import java.security.SecureRandom
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec
import android.util.Base64
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private lateinit var root: LinearLayout
    private lateinit var db: CloudzetDb
    private var ownerEmail = ""
    private var backgroundAt = 0L
    private val sessionTimeoutMs = 5 * 60 * 1000L
    private val syncExecutor = Executors.newSingleThreadExecutor()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.BLACK
        window.navigationBarColor = Color.BLACK
        window.setFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE, android.view.WindowManager.LayoutParams.FLAG_SECURE)
        val sdDb = findSdDatabase()
        if (sdDb == null) { showSdRequired(); return }
        val encrypted = File(sdDb.parentFile, "cloudzet-secure.sqlite")
        if (encrypted.exists()) openCloudzetDatabase(sdDb)
        else showDatabaseChoice(sdDb)
    }

    private fun openCloudzetDatabase(legacy: File) {
        try {
            db = CloudzetDb(this, legacy.absolutePath)
            CloudzetSyncScheduler.schedule(this)
            if (db.owner() == null) showSetup() else showLogin()
        } catch (e: Exception) {
            showDatabaseError(e.message ?: "Database could not be opened safely.")
        }
    }

    private fun showDatabaseChoice(target: File) {
        base("PLUMTV CLOUDZET", "SAFE DATABASE SETUP")
        text("Choose how to initialise this installation. Your original CloudZet database is never deleted or modified.", 15, Color.LTGRAY)
        button("IMPORT MY EXISTING DATABASE") {
            val intent = android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(android.content.Intent.CATEGORY_OPENABLE)
                type = "*/*"
            }
            startActivityForResult(intent, 4102)
        }
        button("CREATE A NEW EMPTY DATABASE") { openCloudzetDatabase(target) }
        text("To import, select the existing cloudzet.sqlite file from the old app's SD-card folder. CloudZet imports a temporary copy into this installation.", 12, Color.GRAY)
    }

    @Deprecated("Uses the platform document picker for compatibility")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: android.content.Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != 4102 || resultCode != RESULT_OK || data?.data == null) return
        val target = findSdDatabase() ?: run { showSdRequired(); return }
        val importCopy = File(target.parentFile, "cloudzet-import-source.sqlite")
        if (importCopy.exists()) {
            showDatabaseError("A previous import copy already exists. It has been preserved; do not delete it. Further import is paused to protect that copy.")
            return
        }
        try {
            val input = contentResolver.openInputStream(data.data!!) ?: throw IllegalStateException("Could not read the selected database.")
            input.use { source -> importCopy.outputStream().use { destination -> source.copyTo(destination) } }
            openCloudzetDatabase(importCopy)
        } catch (e: Exception) {
            showDatabaseError("Import did not complete. The selected original database was not changed. Any temporary import copy has been preserved. " + (e.message ?: ""))
        }
    }

    override fun onPause() {
        if (ownerEmail.isNotEmpty()) backgroundAt = System.currentTimeMillis()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        if (backgroundAt > 0L && System.currentTimeMillis() - backgroundAt >= sessionTimeoutMs && ::db.isInitialized && ownerEmail.isNotEmpty()) {
            ownerEmail = ""
            showLogin()
            toast("Session locked after inactivity. Sign in again.")
        }
        backgroundAt = 0L
    }

    private fun findSdDatabase(): File? {
        for (dir in getExternalFilesDirs(null)) {
            if (dir != null && Environment.isExternalStorageRemovable(dir)) {
                val folder = File(dir, "PLUMTV-Cloudzet/database")
                if ((folder.exists() || folder.mkdirs()) && folder.canWrite()) return File(folder, "cloudzet.sqlite")
            }
        }
        return null
    }

    private fun showDatabaseError(message: String) {
        base("PLUMTV CLOUDZET", "DATABASE PROTECTION")
        text("Cloudzet stopped to protect your SD-card database.", 16, Color.WHITE, true)
        text(message, 13, Color.LTGRAY)
        text("Do not uninstall the app, clear its storage, or delete database files. Your existing data has not been intentionally reset.", 13, Color.LTGRAY)
    }

    override fun onDestroy() {
        if (::db.isInitialized) db.close()
        super.onDestroy()
    }

    private fun showSdRequired() {
        base("PLUMTV CLOUDZET", "SD CARD NOT READY")
        text("Insert a writable removable SD card and reopen Cloudzet. The database will not silently move to internal storage.", 16)
        text("Storage location: Android/data/tv.plum.cloudzet.mobile/files/PLUMTV-Cloudzet/database/", 12, Color.LTGRAY)
    }

    private fun base(title: String, subtitle: String) {
        root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(30), dp(24), dp(24))
            setBackgroundColor(Color.BLACK)
        }
        setContentView(ScrollView(this).apply { addView(root) })
        text(title, 24, Color.WHITE, true)
        text(subtitle, 12, Color.LTGRAY, true)
        line()
    }

    private fun text(value: String, size: Int, color: Int = Color.WHITE, bold: Boolean = false) {
        root.addView(TextView(this).apply {
            text = value; setTextColor(color); setTextSize(TypedValue.COMPLEX_UNIT_SP, size.toFloat())
            if (bold) typeface = Typeface.DEFAULT_BOLD
            setPadding(0, dp(8), 0, dp(8))
        })
    }

    private fun field(hint: String, secret: Boolean = false): EditText {
        return EditText(this).apply {
            this.hint = hint; setHintTextColor(Color.GRAY); setTextColor(Color.WHITE)
            textSize = 16f; setSingleLine(true); setPadding(dp(12), dp(12), dp(12), dp(12))
            setBackgroundColor(0xFF202020.toInt())
            if (secret) inputType = 129
            root.addView(this, LinearLayout.LayoutParams(-1, dp(52)).apply { bottomMargin = dp(10) })
        }
    }

    private fun button(label: String, action: () -> Unit) {
        root.addView(Button(this).apply {
            text = label; setTextColor(Color.BLACK); setBackgroundColor(Color.WHITE)
            setOnClickListener { action() }
        }, LinearLayout.LayoutParams(-1, dp(52)).apply { bottomMargin = dp(10) })
    }

    private fun line() {
        root.addView(View(this).apply { setBackgroundColor(0xFF444444.toInt()) },
            LinearLayout.LayoutParams(-1, dp(1)).apply { topMargin = dp(10); bottomMargin = dp(10) })
    }

    private fun showSetup() {
        base("PLUMTV CLOUDZET", "OWNER SETUP · PRIVATE")
        text("Create the single owner account. The password is stored as a salted PBKDF2 hash, never as plain text.", 14, Color.LTGRAY)
        val email = field("Owner email")
        val pass = field("Create password (12+ characters)", true)
        val confirm = field("Confirm password", true)
        button("CREATE OWNER ACCOUNT") {
            val e = email.text.toString().trim().lowercase()
            val p = pass.text.toString()
            if (!e.contains("@") || p.length < 12 || p != confirm.text.toString()) {
                toast("Enter a valid email and matching password of at least 12 characters.")
            } else {
                val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
                db.saveOwner(e, Base64.encodeToString(salt, Base64.NO_WRAP), Base64.encodeToString(derive(p, salt), Base64.NO_WRAP))
                ownerEmail = e; audit("owner_setup", e); showDashboard()
            }
        }
        text("Local owner access only. No public registration.", 12, Color.GRAY)
    }

    private fun showLogin() {
        base("PLUMTV CLOUDZET", "OWNER SIGN IN")
        val email = field("Owner email")
        val pass = field("Password", true)
        button("SIGN IN") {
            val e = email.text.toString().trim().lowercase()
            val owner = db.owner()
            val salt = Base64.decode(owner?.second ?: "", Base64.NO_WRAP)
            val expected = Base64.decode(owner?.third ?: "", Base64.NO_WRAP)
            if (owner != null && e == owner.first && constantTime(derive(pass.text.toString(), salt), expected)) {
                ownerEmail = e; audit("owner_login", e); showDashboard()
            } else toast("Sign-in details are incorrect.")
        }
    }

    private fun showDashboard() {
        base("PLUMTV CLOUDZET", "PRIVATE OWNER WORKSPACE")
        text("Your PLUM TV cloud workspace", 25, Color.WHITE, true)
        text("Manage CloudZet records and securely check the live PLUM TV connection.", 14, Color.LTGRAY)
        dashboardAction(root, "SYNC NOW") { syncNow() }
        text("Tap SYNC NOW to connect your PLUM TV admin account or refresh your saved catalogue, accounts and subscriptions.", 12, Color.LTGRAY)
        val counts = db.counts()
        val pending = db.pendingSyncCount()
        val live = db.plumSnapshotCounts()
        val connected = db.syncCredentials() != null
        dashboardPanel("WORKSPACE OVERVIEW") {
            addMetric(this, "CONTENT", counts[0].toString())
            addMetric(this, "ACCOUNTS", counts[1].toString())
            addMetric(this, "SUBSCRIPTION RECORDS", counts[2].toString())
            textIn(this, "CloudZet records are stored in your encrypted SD-card database.", 12, Color.LTGRAY, false)
        }
        dashboardPanel("PLUM TV CONNECTION") {
            textIn(this, if (connected) "CONNECTED · ADMIN SYNC" else "NOT CONNECTED", 17,
                if (connected) 0xFF9EE7A5.toInt() else 0xFFFFCC80.toInt(), true)
            textIn(this, "Live snapshot: ${live[0]} content · ${live[1]} accounts · ${live[2]} subscriptions", 13, Color.WHITE, false)
            textIn(this, "Last refresh: ${db.snapshotRefreshedAt()}", 11, Color.LTGRAY, false)
            dashboardAction(this, if (connected) "RECONNECT PLUM TV ADMIN SYNC" else "CONNECT PLUM TV ADMIN SYNC") { connectSync() }
            dashboardAction(this, "VIEW LIVE PLUM TV DATA") { showPlumSnapshot() }
        }
        dashboardPanel("SYNC QUEUE") {
            textIn(this, "$pending PENDING CHANGE(S)", 19,
                if (pending > 0) 0xFFFFCC80.toInt() else 0xFF9EE7A5.toInt(), true)
            textIn(this, "CloudZet works offline and queues its own records for secure sync.", 12, Color.LTGRAY, false)
        }
        dashboardPanel("MANAGE CLOUDZET") {
            dashboardAction(this, "ADD CONTENT RECORD") { addRecord("content") }
            dashboardAction(this, "ADD ACCOUNT RECORD") { addRecord("accounts") }
            dashboardAction(this, "ADD SUBSCRIPTION RECORD") { addRecord("subscriptions") }
            dashboardAction(this, "VIEW ALL LOCAL RECORDS") { showRecords() }
        }
        dashboardPanel("PRIVATE SD-CARD STORAGE") {
            textIn(this, db.pathLabel(), 11, Color.WHITE, false)
            textIn(this, "SQLCipher AES-256 · Android Keystore protected key · Offline-first storage", 12, Color.LTGRAY, false)
            dashboardAction(this, "CREATE ENCRYPTED BACKUP") { backup() }
        }
        dashboardAction(root, "SIGN OUT") { ownerEmail = ""; showLogin() }
        text("PLUM TV data is read-only. CloudZet does not modify PLUM TV sign-ins, subscriptions, payments, or catalogue records.", 11, Color.LTGRAY)
    }

    private fun dashboardPanel(title: String, content: LinearLayout.() -> Unit) {
        val panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(14), dp(16), dp(14))
            background = android.graphics.drawable.GradientDrawable().apply {
                setColor(0xFF151515.toInt()); setStroke(dp(1), 0xFF444444.toInt()); cornerRadius = dp(14).toFloat()
            }
        }
        textIn(panel, title, 12, 0xFFBDBDBD.toInt(), true)
        panel.content()
        root.addView(panel, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8); bottomMargin = dp(8) })
    }

    private fun textIn(parent: LinearLayout, value: String, size: Int, color: Int, bold: Boolean) {
        parent.addView(TextView(this).apply {
            text = value; setTextColor(color); setTextSize(TypedValue.COMPLEX_UNIT_SP, size.toFloat())
            if (bold) typeface = Typeface.DEFAULT_BOLD
            setPadding(0, dp(5), 0, dp(5))
        })
    }

    private fun addMetric(parent: LinearLayout, label: String, value: String) {
        val metric = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; setPadding(dp(12), dp(8), dp(12), dp(8))
            background = android.graphics.drawable.GradientDrawable().apply { setColor(0xFF222222.toInt()); cornerRadius = dp(9).toFloat() }
        }
        textIn(metric, value, 23, Color.WHITE, true); textIn(metric, label, 10, Color.LTGRAY, true)
        parent.addView(metric, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(5); bottomMargin = dp(5) })
    }

    private fun dashboardAction(parent: LinearLayout, label: String, action: () -> Unit) {
        val control = TextView(this).apply {
            text = label; gravity = android.view.Gravity.CENTER_VERTICAL; setTextColor(Color.WHITE)
            textSize = 13f; typeface = Typeface.DEFAULT_BOLD; setPadding(dp(14), 0, dp(14), 0)
            background = android.graphics.drawable.GradientDrawable().apply {
                setColor(0xFF292929.toInt()); setStroke(dp(1), 0xFF666666.toInt()); cornerRadius = dp(9).toFloat()
            }
            setOnClickListener { action() }
        }
        parent.addView(control, LinearLayout.LayoutParams(-1, dp(48)).apply { topMargin = dp(5); bottomMargin = dp(5) })
    }

    private fun connectSync() {
        val email = EditText(this).apply { hint = "PLUM TV administrator email"; setTextColor(Color.BLACK) }
        val password = EditText(this).apply { hint = "PLUM TV administrator password"; setTextColor(Color.BLACK); inputType = 129 }
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(8), dp(20), dp(8))
            addView(email); addView(password)
        }
        AlertDialog.Builder(this).setTitle("Connect secure PLUM TV sync").setMessage(
            "Use the email and password of an existing PLUM TV administrator account. Your password is sent directly to Supabase Auth over HTTPS and is not saved in CloudZet."
        ).setView(layout).setNegativeButton("Cancel", null).setPositiveButton("CONNECT", null).create().also { dialog ->
            dialog.setOnShowListener {
                dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                    val e = email.text.toString().trim()
                    val p = password.text.toString()
                    if (e.isBlank() || p.isBlank()) { toast("Enter your PLUM TV administrator login."); return@setOnClickListener }
                    dialog.dismiss()
                    toast("Connecting securely…")
                    syncExecutor.execute {
                        try {
                            CloudzetSync.connect(db, e, p)
                            CloudzetSyncScheduler.schedule(this)
                            runOnUiThread { toast("PLUM TV sync connected."); showDashboard() }
                        } catch (ex: Exception) {
                            runOnUiThread { toast("Sync connection failed: " + (ex.message ?: "Please check the login.")) }
                        }
                    }
                }
            }
            dialog.show()
        }
    }

    private fun syncNow() {
        if (db.syncCredentials() == null) { toast("Connect your PLUM TV administrator account first."); connectSync(); return }
        toast("Sync started. CloudZet keeps working locally while it runs.")
        syncExecutor.execute {
            try {
                val result = CloudzetSync.sync(db)
                runOnUiThread { toast(result); showDashboard() }
            } catch (ex: Exception) {
                runOnUiThread { toast("Sync paused safely: " + (ex.message ?: "No connection.")); showDashboard() }
            }
        }
    }

    private fun addRecord(kind: String) {
        val title = EditText(this).apply { hint = "Title / reference"; setTextColor(Color.BLACK) }
        val details = EditText(this).apply { hint = "Details (do not enter passwords or card data)"; setTextColor(Color.BLACK) }
        val layout = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(24, 8, 24, 8); addView(title); addView(details) }
        AlertDialog.Builder(this).setTitle("New $kind record").setView(layout)
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Save") { _, _ ->
                val t = title.text.toString().trim()
                if (t.isNotEmpty()) { db.insert(kind, t, details.text.toString()); audit("record_created", kind); showDashboard() }
                else toast("A title is required.")
            }.show()
    }

    private fun showPlumSnapshot() {
        base("PLUM TV LIVE DATA", "READ-ONLY COPY · ENCRYPTED ON SD CARD")
        text("Last refreshed: ${db.snapshotRefreshedAt()}", 12, Color.LTGRAY)
        val rows = db.plumSnapshotRecords()
        if (rows.isEmpty()) text("No live snapshot yet. Connect a PLUM TV administrator account and run SYNC NOW while online.", 14, Color.LTGRAY)
        rows.forEach { row ->
            text("[${row.first.uppercase()}]  ${row.second}", 15, Color.WHITE, true)
            text(row.third, 11, Color.LTGRAY)
            line()
        }
        button("BACK TO DASHBOARD") { showDashboard() }
    }

    private fun showRecords() {
        base("CLOUDZET RECORDS", "SAVED ON SD CARD")
        val rows = db.records()
        if (rows.isEmpty()) text("No records yet.", 14, Color.LTGRAY)
        rows.forEach { row -> text("[${row.first}]  ${row.second}", 15, Color.WHITE, true); text(row.third, 12, Color.LTGRAY); line() }
        button("BACK TO DASHBOARD") { showDashboard() }
    }

    private fun backup() {
        try {
            val source = File(db.pathLabel())
            val target = File(source.parentFile, "cloudzet-backup-${System.currentTimeMillis()}.sqlite")
            db.backupTo(target)
            audit("database_backup", target.name); toast("Encrypted backup verified and saved on SD card.")
        } catch (e: Exception) { toast("Backup failed: ${e.message}") }
    }

    private fun audit(event: String, detail: String) { db.audit(event, detail) }

    private fun derive(password: String, salt: ByteArray): ByteArray {
        val spec = PBEKeySpec(password.toCharArray(), salt, 310000, 256)
        return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
    }
    private fun constantTime(a: ByteArray, b: ByteArray): Boolean {
        if (a.size != b.size) return false
        var diff = 0
        for (i in a.indices) diff = diff or (a[i].toInt() xor b[i].toInt())
        return diff == 0
    }
    private fun toast(message: String) = Toast.makeText(this, message, Toast.LENGTH_LONG).show()
    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()
}

