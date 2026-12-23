package com.hopechat

import android.location.Address
import android.location.Geocoder
import android.os.Build
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import java.util.Locale

/** Reverse geocoding with the phone's own android.location.Geocoder, so no third-party map service is called. */
class HopeChatGeocoderModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "HopeChatGeocoder"

  @ReactMethod
  fun reverseGeocode(lat: Double, lng: Double, promise: Promise) {
    if (!Geocoder.isPresent()) {
      promise.resolve(null)
      return
    }
    try {
      val geocoder = Geocoder(reactContext, Locale.getDefault())
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        geocoder.getFromLocation(
          lat,
          lng,
          1,
          object : Geocoder.GeocodeListener {
            override fun onGeocode(addresses: MutableList<Address>) {
              promise.resolve(addresses.firstOrNull()?.let { toMap(it) })
            }

            override fun onError(errorMessage: String?) {
              promise.reject("geocode_failed", errorMessage ?: "Geocoder error")
            }
          },
        )
      } else {
        // The older call blocks on the network, so it gets its own thread.
        Thread {
          try {
            @Suppress("DEPRECATION")
            val addresses = geocoder.getFromLocation(lat, lng, 1)
            promise.resolve(addresses?.firstOrNull()?.let { toMap(it) })
          } catch (e: Exception) {
            promise.reject("geocode_failed", e)
          }
        }.start()
      }
    } catch (e: Exception) {
      promise.reject("geocode_failed", e)
    }
  }

  /** Same field names as the iOS module (CLPlacemark). */
  private fun toMap(a: Address): WritableMap = Arguments.createMap().apply {
    putString("name", a.featureName)
    putString("thoroughfare", a.thoroughfare)
    putString("subThoroughfare", a.subThoroughfare)
    putString("subLocality", a.subLocality)
    putString("locality", a.locality)
    putString("subAdministrativeArea", a.subAdminArea)
    putString("administrativeArea", a.adminArea)
    putString("country", a.countryName)
  }
}
