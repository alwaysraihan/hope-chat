package com.hopechat

import android.app.Activity
import android.graphics.drawable.AnimatedVectorDrawable
import android.view.View
import android.view.ViewGroup
import androidx.appcompat.content.res.AppCompatResources
import com.facebook.react.bridge.UiThreadUtil
import com.zoontek.rnbootsplash.RNBootSplashModuleImpl
import com.zoontek.rnbootsplash.RNBootSplashView

/**
 * A circle that closes round the logo on the splash screen (res/drawable/splash_circle.xml), as in Hopenity. It is
 * drawn over the splash view itself, so it fades out and goes away together with it, and never keeps the splash up.
 */
object SplashCircle {
  /** Call right after RNBootSplash.init: that adds its view through this same queue, so the view is there by then. */
  fun attach(activity: Activity) = UiThreadUtil.runOnUiThread { draw(activity) }

  private fun draw(activity: Activity) {
    val decor = activity.window.decorView as ViewGroup
    val splash =
        (0 until decor.childCount).map(decor::getChildAt).firstOrNull { it is RNBootSplashView } ?: return
    val circle =
        AppCompatResources.getDrawable(activity, R.drawable.splash_circle) as? AnimatedVectorDrawable ?: return

    // One UI 4 draws the logo at half size; the circle follows.
    val half = circle.intrinsicWidth / if (RNBootSplashModuleImpl.isSamsungOneUI4) 4 else 2
    fun center(view: View) {
      val (x, y) = view.width / 2 to view.height / 2
      circle.setBounds(x - half, y - half, x + half, y + half)
    }
    center(splash)
    splash.addOnLayoutChangeListener { view, _, _, _, _, _, _, _, _ -> center(view) }
    splash.overlay.add(circle)
    circle.start()
  }
}
