package tv.plum.cloudzet

import android.app.Activity
import android.app.AlertDialog
import android.os.Bundle
import android.os.Environment
import android.graphics.Color
import android.graphics.Typeface
import android.view.View
import android.widget.*
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import android.content.Context
import android.util.TypedValue
import java.io.File
import java.security.SecureRandom
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec
import android.util.Base64

class MainActivity : Activity() {
    private lateinit var root: LinearLayout
    private lateinit var db: CloudzetDb
    private var ownerEmail = ""
    private var backgroundAt = 0L
    private val sessionTimeoutMs = 5 * 60 * 1000L

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.BLACK
        window.navigationBarColor = Color.BLACK
        window.setFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE, android.view.WindowManager.LayoutParams.FLAG_SECURE)
        val sdDb = findSdDatabase()
        if (sdDb == null) { showSdRequired(); return }
        db = CloudzetDb(this, sdDb.absolutePath)
        if (db.owner() == null) showSetup() else showLogin()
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

    private fun showSdRequired() {
        base("PLUMTV CLOUDZET", "SD CARD NOT READY")
        text("Insert a writable removable SD card and reopen Cloudzet. The database will not silently move to internal storage.", 16)
        text("Storage location: Android/data/tv.plum.cloudzet/files/PLUMTV-Cloudzet/database/", 12, Color.LTGRAY)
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
        base("PLUMTV CLOUDZET", "OWNER DASHBOARD")
        text("SD CARD DATABASE", 12, Color.LTGRAY, true)
        text(db.pathLabel(), 11, Color.WHITE)
        val counts = db.counts()
        text("CONTENT  ${counts[0]}     ACCOUNTS  ${counts[1]}     SUBSCRIPTIONS  ${counts[2]}", 14, Color.WHITE, true)
        line()
        button("ADD CONTENT RECORD") { addRecord("content") }
        button("ADD ACCOUNT RECORD") { addRecord("accounts") }
        button("ADD SUBSCRIPTION RECORD") { addRecord("subscriptions") }
        button("VIEW ALL RECORDS") { showRecords() }
        button("BACKUP DATABASE TO SD CARD") { backup() }
        button("SIGN OUT") { ownerEmail = ""; showLogin() }
        text("This build stores data locally on SD card. Remote dashboard/API and PLUM TV production integration are not enabled.", 12, Color.LTGRAY)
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

    private fun showRecords() {
        base("CLOUDZET RECORDS", "SAVED ON SD CARD")
        val rows = db.records()
        if (rows.isEmpty()) text("No records yet.", 14, Color.LTGRAY)
        rows.forEach { row -> text("[${row.first}]  ${row.second}", 15, Color.WHITE, true); text(row.third, 12, Color.LTGRAY); line() }
        button("BACK TO DASHBOARD") { showDashboard() }
    }

    private fun backup() {
        try {
            db.checkpoint()
            val source = File(db.pathLabel())
            val target = File(source.parentFile, "cloudzet-backup-${System.currentTimeMillis()}.sqlite")
            source.copyTo(target, overwrite = false)
            audit("database_backup", target.name); toast("Backup saved on SD card.")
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

private class CloudzetDb(context: Context, filePath: String) : SQLiteOpenHelper(context, filePath, null, 2) {
    private val dbFile = File(filePath)
    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL("CREATE TABLE records(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, title TEXT NOT NULL, details TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)")
        db.execSQL("CREATE TABLE audit_events(id INTEGER PRIMARY KEY AUTOINCREMENT, event TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)")
        db.execSQL("CREATE INDEX records_kind_idx ON records(kind)")
        db.execSQL("CREATE TABLE owner_auth(id INTEGER PRIMARY KEY CHECK(id=1), email TEXT NOT NULL, salt TEXT NOT NULL, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)")
    }
    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        if (oldVersion < 2) db.execSQL("CREATE TABLE IF NOT EXISTS owner_auth(id INTEGER PRIMARY KEY CHECK(id=1), email TEXT NOT NULL, salt TEXT NOT NULL, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)")
    }
    fun saveOwner(email: String, salt: String, hash: String) {
        writableDatabase.execSQL("INSERT OR REPLACE INTO owner_auth(id,email,salt,password_hash) VALUES(1,?,?,?)", arrayOf(email, salt, hash))
    }
    fun owner(): Triple<String, String, String>? {
        readableDatabase.rawQuery("SELECT email,salt,password_hash FROM owner_auth WHERE id=1", null).use {
            if (it.moveToFirst()) return Triple(it.getString(0), it.getString(1), it.getString(2))
        }
        return null
    }
    fun pathLabel() = dbFile.absolutePath
    fun counts(): IntArray {
        val d = readableDatabase
        fun count(kind: String): Int = d.rawQuery("SELECT COUNT(*) FROM records WHERE kind=?", arrayOf(kind)).use { if (it.moveToFirst()) it.getInt(0) else 0 }
        return intArrayOf(count("content"), count("accounts"), count("subscriptions"))
    }
    fun insert(kind: String, title: String, details: String) {
        writableDatabase.execSQL("INSERT INTO records(kind,title,details) VALUES(?,?,?)", arrayOf(kind, title, details))
    }
    fun records(): List<Triple<String, String, String>> {
        val out = mutableListOf<Triple<String, String, String>>()
        readableDatabase.rawQuery("SELECT kind,title,details FROM records ORDER BY id DESC", null).use {
            while (it.moveToNext()) out.add(Triple(it.getString(0), it.getString(1), it.getString(2)))
        }
        return out
    }
    fun audit(event: String, detail: String) {
        writableDatabase.execSQL("INSERT INTO audit_events(event,detail) VALUES(?,?)", arrayOf(event, detail))
    }
    fun checkpoint() {
        writableDatabase.rawQuery("PRAGMA wal_checkpoint(FULL)", null).use { while (it.moveToNext()) {} }
    }
}
