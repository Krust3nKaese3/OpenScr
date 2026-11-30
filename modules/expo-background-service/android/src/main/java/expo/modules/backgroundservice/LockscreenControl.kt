package expo.modules.backgroundservice

import android.app.Activity
import android.app.Application
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import org.json.JSONArray
import org.json.JSONObject

/**
 * Foreground-service notification with up to three lock-screen action
 * buttons. The host JS layer paginates longer lists and owns the text.
 */
object LockscreenHub {
  const val ACTION = "expo.modules.backgroundservice.LOCKSCREEN_ACTION"
  const val EXTRA_ID = "actionId"
  const val CHANNEL_ID = "openscr_lockscreen"
  const val NOTIFICATION_ID = 73
  const val TITLE_MAX = 80
  const val TEXT_MAX = 240
  const val LABEL_MAX = 24
  const val ID_MAX = 64

  var listener: ((String) -> Unit)? = null
  var currentActivity: Activity? = null
    private set

  fun noteActivity(activity: Activity?) {
    if (activity != null) currentActivity = activity
  }

  @Volatile var showing = false
    private set

  @Volatile var serviceLive = false

  private var watchInstalled = false
  private val main = Handler(Looper.getMainLooper())
  private val resumeTick = object : Runnable {
    override fun run() {
      if (!showing) return
      keepWebViewsAlive()
      main.postDelayed(this, 15_000)
    }
  }

  private val life = object : Application.ActivityLifecycleCallbacks {
    override fun onActivityResumed(activity: Activity) {
      currentActivity = activity
      if (showing) keepWebViewsAlive(activity)
    }
    override fun onActivityPaused(activity: Activity) {
      if (showing) main.post { keepWebViewsAlive(activity) }
    }
    override fun onActivityStarted(activity: Activity) { currentActivity = activity }
    override fun onActivityDestroyed(activity: Activity) {
      if (currentActivity === activity) currentActivity = null
    }
    override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {}
    override fun onActivityStopped(activity: Activity) {}
    override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
  }

  fun attach(context: Context) {
    if (watchInstalled) return
    val app = context.applicationContext as? Application ?: return
    app.registerActivityLifecycleCallbacks(life)
    watchInstalled = true
  }

  fun emit(id: String) {
    if (id.isBlank()) return
    listener?.invoke(id)
  }

  fun show(context: Context, json: String) {
    attach(context)
    showing = true
    val app = context.applicationContext
    val payload = parse(json)
    createChannel(app)
    if (serviceLive) {
      manager(app).notify(NOTIFICATION_ID, buildNotification(app, payload))
    } else {
      val intent = Intent(app, LockscreenControlService::class.java)
        .putExtra("payload", payload.toString())
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) app.startForegroundService(intent)
      else app.startService(intent)
    }
    main.removeCallbacks(resumeTick)
    main.post(resumeTick)
    keepWebViewsAlive()
  }

  fun hide(context: Context) {
    showing = false
    main.removeCallbacks(resumeTick)
    val app = context.applicationContext
    app.stopService(Intent(app, LockscreenControlService::class.java))
    manager(app).cancel(NOTIFICATION_ID)
  }

  fun buildNotification(context: Context, payload: JSONObject): Notification {
    val title = clip(payload.optString("title"), TITLE_MAX).ifBlank { "OpenScr" }
    val text = clip(payload.optString("text"), TEXT_MAX)
    val builder = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.ic_media_play)
      .setContentTitle(title)
      .setContentText(text)
      .setStyle(NotificationCompat.BigTextStyle().bigText(text))
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setSound(null)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setContentIntent(pending(context, 0, ""))
    val actions = payload.optJSONArray("actions") ?: JSONArray()
    val limit = minOf(3, actions.length())
    for (i in 0 until limit) {
      val row = actions.optJSONObject(i) ?: continue
      val id = clip(row.optString("id"), ID_MAX)
      val label = clip(row.optString("label"), LABEL_MAX)
      if (id.isBlank() || label.isBlank()) continue
      builder.addAction(NotificationCompat.Action.Builder(0, label, pending(context, i + 1, id)).build())
    }
    return builder.build()
  }

  fun keepWebViewsAlive(activity: Activity? = currentActivity) {
    val root = activity ?: return
    main.post {
      try {
        walk(root.window?.decorView)
      } catch (_: Throwable) {}
    }
  }

  private fun walk(view: View?) {
    when (view) {
      is WebView -> {
        view.resumeTimers()
        view.onResume()
      }
      is ViewGroup -> {
        for (i in 0 until view.childCount) walk(view.getChildAt(i))
      }
    }
  }

  private fun parse(json: String): JSONObject =
    try { JSONObject(json) } catch (_: Exception) { JSONObject() }

  private fun clip(value: String?, max: Int): String {
    val clean = (value ?: "").replace(Regex("[\\u0000-\\u001f\\u007f]"), " ").replace(Regex("\\s+"), " ").trim()
    return if (clean.length > max) clean.substring(0, max) else clean
  }

  private fun pending(context: Context, request: Int, actionId: String): PendingIntent {
    val intent = Intent(context, LockscreenActionReceiver::class.java)
      .setAction(ACTION)
      .putExtra(EXTRA_ID, actionId)
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    return PendingIntent.getBroadcast(context, request, intent, flags)
  }

  private fun createChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val channel = NotificationChannel(CHANNEL_ID, "Sperrbildschirm-Steuerung", NotificationManager.IMPORTANCE_LOW)
    channel.description = "Tasten einer offenen OpenScrapp auf dem Sperrbildschirm"
    channel.setSound(null, null)
    channel.enableVibration(false)
    channel.setShowBadge(false)
    channel.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    manager(context).createNotificationChannel(channel)
  }

  private fun manager(context: Context) =
    context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
}

class LockscreenControlService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val payload = try {
      JSONObject(intent?.getStringExtra("payload") ?: "{}")
    } catch (_: Exception) {
      JSONObject()
    }
    LockscreenHub.attach(this)
    try {
      val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q)
        ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC else 0
      ServiceCompat.startForeground(this, LockscreenHub.NOTIFICATION_ID, LockscreenHub.buildNotification(this, payload), type)
      LockscreenHub.serviceLive = true
    } catch (e: Exception) {
      NativeLog.add(this, "FEHLER lockscreen startForeground: ${e.javaClass.simpleName}: ${e.message}")
      LockscreenHub.serviceLive = false
      LockscreenHub.hide(this)
      stopSelf()
      return START_NOT_STICKY
    }
    LockscreenHub.keepWebViewsAlive()
    return START_NOT_STICKY
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    LockscreenHub.hide(this)
    stopSelf()
  }

  override fun onDestroy() {
    LockscreenHub.serviceLive = false
    if (LockscreenHub.showing) {
      // Service died while a session was active: drop the notice so it cannot linger without JS.
      try { (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).cancel(LockscreenHub.NOTIFICATION_ID) } catch (_: Exception) {}
    }
    super.onDestroy()
  }
}

class LockscreenActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != LockscreenHub.ACTION) return
    val id = intent.getStringExtra(LockscreenHub.EXTRA_ID) ?: return
    LockscreenHub.keepWebViewsAlive()
    LockscreenHub.emit(id)
  }
}
