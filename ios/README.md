# Gym Up for iPhone

Development project for iOS 16 and later. The app opens the existing Gym Up dashboard in a WKWebView and adds a native, read-only HealthKit connection. It needs the hosted dashboard and an internet connection. This is source code, not a signed installation or App Store release.

## Build and install

1. Use a Mac with full Xcode and an installed iOS SDK. Open GymUp.xcodeproj.
2. In the GymUp target under Signing & Capabilities, choose your Apple Developer team, change the bundle ID to an available identifier for that team and confirm the HealthKit capability and signing profile. The app only requests read access.
3. Select a physical iPhone with Health data as the destination and run. In Progress, open Health connections, choose the metrics and tap Allow selected readings. Confirm each permission in the system sheet. Refresh by reopening the app or using Apply and refresh.
4. Before inviting testers, verify on a device and distribute through a signed build with your own developer account.

## What to verify on the phone

- Allow only steps. Compare the day and week against Health, including a day with Watch and phone records. Denied or unavailable metrics should remain empty.
- Grant additional types from Health. Switch back to Gym Up, test a day boundary and confirm the latest body mass uses the preferred display units. Manual weight entries have priority.
- Disconnect in Gym Up and relaunch. Confirm no automatic reading occurs. Revoke access in the Health app to remove system permission too.
- Test the food camera, App Switcher privacy cover, offline retry, sign-in redirects and sign-out. The native WebView has a separate cookie and storage container from Safari. Local goals, imported files, workouts and meals do not move across containers automatically.
- No background delivery or HealthKit writes are requested. The app refreshes on foreground, uses the last 90 calendar days and does not treat the permission prompt's completion as proof of read authorization.
- Live readings are delivered only to the hosted Gym Up dashboard's main frame and kept in memory. Protect the deployment and review all web scripts before distributing updates. No live HealthKit readings are sent to the Gym Up database by this implementation. A web export imported manually remains stored in that browser until removed.

## Verification boundary

The Swift source was syntax parsed. Project and entitlement property lists were linted. The web interface was tested with synthetic imports and simulated bridge events. Full compilation, device signing and native HealthKit operation still require Xcode and a test iPhone.

## Phase 9 device checks

- Live access now includes mean daily pulse, asleep minutes and workout counts alongside the original five metrics. The bridge filters by profile and selected fields. Exercise counts are shown separately from Gym Up sessions. Compare a night with awake intervals and overlapping devices with the Health app.
- Verify the optional readiness switch, removal of access, sign-out, and switching between a guest profile and a signed-in member. Confirm no selected live values appear in account uploads.
- Test Face ID or the passcode under Settings → App lock. Check launch, background protection, failed authentication and unlock with VoiceOver.
- Verify barcode capture through Vision, camera permissions and manual barcode fallback. Local notifications require permission. Test training weekdays and daily meals, then turn them off. Signing out should cancel the schedule.
- Verify the launch screen, icon, privacy text and store metadata on actual iPhones. The current widget is Android-only. The web routes support links to individual workouts, programmes, challenges and profiles. No Apple universal-link domain has been configured.

See [Apple HealthKit access](https://developer.apple.com/documentation/healthkit/authorizing-access-to-health-data).

### Phase 10 device checks

Open the bell and choose Reminders. Select a future time and training days, enable Notify this phone and save. Approve notifications in iOS, then reopen Reminders and use Send a test alert. Allow five seconds and tap the alert to return to Train. Check an actual meal reminder opens Food. Forms already on screen are preserved. Check again with permission denied, app lock enabled and after sign-out.

This build schedules up to 56 local alerts over 28 days. Opening the app on a new day renews this window. Logging a meal or training on this device skips its remaining reminder today. Quiet hours use the device clock. Remote social notifications through APNs are outside this build. Signed-in web push is separate and tied to the current session.
