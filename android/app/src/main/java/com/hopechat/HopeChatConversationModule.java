package com.hopechat;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.service.notification.StatusBarNotification;
import android.util.Log;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Shows a message notification as a conversation, like WhatsApp: the person's photo on the left with
 * HopeChat's icon as a small badge on it. Android does that only for a notification tied to a long-lived
 * shortcut, which Notifee cannot set, so the notification it has just posted is posted again with one.
 *
 * Android 13 and up only: earlier versions would also list these people when the app's icon is held down.
 */
public class HopeChatConversationModule extends ReactContextBaseJavaModule {
  public static final String NAME = "HopeChatConversation";
  private static final String PREFIX = "chat_";

  private final ReactApplicationContext context;

  public HopeChatConversationModule(ReactApplicationContext context) {
    super(context);
    this.context = context;
  }

  @Override
  public String getName() {
    return NAME;
  }

  /** `notificationId` is the id given to Notifee, which posts under its hash code. */
  @ReactMethod
  public void show(String notificationId, String chatId, String name, Promise promise) {
    if (Build.VERSION.SDK_INT < 33 || chatId.isEmpty() || name.trim().isEmpty()) {
      promise.resolve(false);
      return;
    }
    try {
      NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
      Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
      StatusBarNotification posted = null;
      for (StatusBarNotification n : manager.getActiveNotifications()) {
        if (n.getId() == notificationId.hashCode()) posted = n;
      }
      Icon photo = posted == null ? null : posted.getNotification().getLargeIcon();
      if (open == null || photo == null) {
        promise.resolve(false);
        return;
      }
      ShortcutInfo shortcut = new ShortcutInfo.Builder(context, PREFIX + chatId)
        .setShortLabel(name)
        .setIcon(photo)
        .setIntent(open.setAction(Intent.ACTION_MAIN))
        .setLongLived(true)
        .setExcludedFromSurfaces(ShortcutInfo.SURFACE_LAUNCHER)
        .build();
      context.getSystemService(ShortcutManager.class).pushDynamicShortcut(shortcut);
      Notification again = Notification.Builder.recoverBuilder(context, posted.getNotification())
        .setShortcutId(PREFIX + chatId)
        .setOnlyAlertOnce(true)
        .build();
      manager.notify(posted.getTag(), posted.getId(), again);
      promise.resolve(true);
    } catch (Exception e) {
      // The notification Notifee posted is still there.
      Log.w(NAME, "could not show as a conversation", e);
      promise.resolve(false);
    }
  }

  /** Forget a chat's name and photo (it was locked or hidden), or every chat's when `chatId` is empty. */
  @ReactMethod
  public void forget(String chatId, Promise promise) {
    if (Build.VERSION.SDK_INT >= 33) {
      try {
        ShortcutManager shortcuts = context.getSystemService(ShortcutManager.class);
        List<String> ids = new ArrayList<>();
        if (!chatId.isEmpty()) {
          ids = Collections.singletonList(PREFIX + chatId);
        } else {
          int kinds = ShortcutManager.FLAG_MATCH_DYNAMIC | ShortcutManager.FLAG_MATCH_CACHED;
          for (ShortcutInfo s : shortcuts.getShortcuts(kinds)) ids.add(s.getId());
        }
        shortcuts.removeLongLivedShortcuts(ids);
      } catch (Exception e) {
        Log.w(NAME, "could not forget", e);
      }
    }
    promise.resolve(null);
  }
}
