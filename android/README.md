# Gym Up Android preview

This Android 14+ client uses the platform Health Connect APIs, Android WebView, ZXing core 3.5.3, a static shortcuts widget, the system camera and image picker, device authentication and local notifications. It opens the same Gym Up service as the browser. Use an isolated test account for the pilot.

## Build

Open this directory in Android Studio with JDK 17, Android SDK 35 and Gradle 8.9. The project uses Android Gradle Plugin 8.7.3. With the SDK configured, run `gradle :app:assembleDebug`. Use your own protected upload key and a signed release bundle for any future store submission. No store credentials are included. The local APK provided for evaluation uses a separate test certificate.

## Device checks before distribution

1. Test launch, orientation, poor connectivity and swipe or button Back navigation. Health data should never appear on a page outside the Gym Up origin. Test app lock, device credential fallback, cancellation and relaunch. Screen capture is blocked on the native client.
2. In Progress → Health connections, select steps alone. Deny access, grant access, change the selection and revoke it in the system settings. Check after returning from the background and switching accounts. Disconnecting must stop future reads. The operating system controls the underlying grants.
3. The client queries the last 30 days. It uses provider totals for steps, distance, exercise and active calories, daily mean weight and pulse, sleep in noon-to-noon groups and distinct workout intervals by local start date. Exercise and workout counts share a permission. Compare results with source devices, including overnight sleep, time-zone changes, overlapping sources and empty days.
4. Live values remain in memory. Only the chosen fields are passed to the foreground Gym Up page. The additional readiness switch starts off. No live measurements are stored in the Gym Up account. Any specific training or meal log that a member saves follows the existing account sync rules.
5. Test an EAN product using Food → Barcode → Live camera → Read barcode. Frames stay on the phone. A decoded number may be sent to the existing catalogue lookup. Test camera refusal and image picking.
6. Test meal and weekday workout reminders, quiet hours, device reboot and sign-out. Android may delay local reminders. Test the widget and open a direct workout using `gymup://open/Workouts/workout/0`. Shortcuts show no personal data.
7. Before Play internal testing, review permissions, device results, privacy disclosures and the Health Connect declaration with the developer account owner. Confirm the package name and use a release signing key.

## Dependencies and references

ZXing core is distributed under the [Apache License 2.0](https://github.com/zxing/zxing/blob/master/LICENSE). See Google's [Health Connect setup](https://developer.android.com/health-and-fitness/health-connect/get-started) and [platform API](https://developer.android.com/reference/android/health/connect/HealthConnectManager).
