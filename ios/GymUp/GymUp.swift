import SwiftUI
import WebKit
import HealthKit
import LocalAuthentication
import UserNotifications
import Vision

@MainActor
private final class DeviceLock: ObservableObject {
    @Published var locked = UserDefaults.standard.bool(forKey: "GymUp.Lock")
    private var checking = false
    private var enabled: Bool { UserDefaults.standard.bool(forKey: "GymUp.Lock") }

    func background() { locked = enabled }
    func authorize(change: Bool = false) {
        guard !checking, change || locked else { return }
        let context = LAContext()
        let prompt = change ? (enabled ? "Disable Gym Up app lock" : "Enable Gym Up app lock") : "Unlock Gym Up"
        checking = true
        context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: prompt) { passed, _ in
            DispatchQueue.main.async {
                self.checking = false
                guard passed else { return }
                if change { UserDefaults.standard.set(!self.enabled, forKey: "GymUp.Lock") }
                self.locked = UIApplication.shared.applicationState == .background && self.enabled
            }
        }
    }
}

@main
struct GymUpApp: App {
    @Environment(\.scenePhase) private var phase

    @StateObject private var deviceLock = DeviceLock()
    var body: some Scene {
        WindowGroup {
            ZStack {
                Color(red: 0.965, green: 0.965, blue: 0.957).ignoresSafeArea()
                DashboardView(deviceLock: deviceLock)
                    .privacySensitive()
                    .opacity(phase == .active && !deviceLock.locked ? 1 : 0)
                    .allowsHitTesting(!deviceLock.locked && phase == .active)
                    .accessibilityHidden(deviceLock.locked || phase != .active)
                if deviceLock.locked {
                    Button("Unlock Gym Up") { deviceLock.authorize() }.buttonStyle(.borderedProminent).tint(.orange)
                }
            }
            .onChange(of: phase) { p in
                if p == .background { deviceLock.background() }
                if p == .active { deviceLock.authorize() }
            }
        }
    }
}

private struct DashboardView: UIViewRepresentable {
    let deviceLock: DeviceLock
    func makeCoordinator() -> HealthBridge { HealthBridge(deviceLock) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        let bridge = context.coordinator
        config.userContentController.add(bridge, name: "gymHealth")
        config.allowsInlineMediaPlayback = true
        let web = WKWebView(frame: .zero, configuration: config)
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsBackForwardNavigationGestures = true
        web.navigationDelegate = bridge
        bridge.web = web
        web.load(URLRequest(url: HealthBridge.dashboard))
        return web
    }

    func updateUIView(_ view: WKWebView, context: Context) {}

    static func dismantleUIView(_ web: WKWebView, coordinator: HealthBridge) {
        web.configuration.userContentController.removeScriptMessageHandler(forName: "gymHealth")
        coordinator.stop()
    }
}

@MainActor
private final class HealthBridge: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    static let dashboard = URL(string: "https://gym-up-abeokuta.onrender.com/#Dashboard")!
    weak var web: WKWebView?
    private let store = HKHealthStore()
    private let deviceLock: DeviceLock
    private var owner = ""
    private var fields = Set<String>()
    private let defaults = UserDefaults.standard
    private var generation = UUID()
    private var ready = false
    private var requesting = false
    private var running: [HKQuery] = []

    private var enabled: Bool {
        !fields.isEmpty && defaults.string(forKey: "GymUp.HealthOwner") == owner
    }

    // Keys match the dashboard. Quantities are read-only, grouped by local calendar day.
    private let metrics: [(String, HKQuantityTypeIdentifier, HKUnit)] = [
        ("steps", .stepCount, .count()),
        ("active", .activeEnergyBurned, .kilocalorie()),
        ("distance", .distanceWalkingRunning, .meterUnit(with: .kilo)),
        ("exercise", .appleExerciseTime, .minute()),
        ("weight", .bodyMass, .gramUnit(with: .kilo)),
        ("heart", .heartRate, .count().unitDivided(by: .minute()))
    ]

    init(_ lock: DeviceLock) {
        deviceLock = lock
        super.init()
        NotificationCenter.default.addObserver(self, selector: #selector(activated),
            name: UIApplication.didBecomeActiveNotification, object: nil)
    }

    private func trusted(_ url: URL?) -> Bool {
        guard let url else { return false }
        return url.scheme == "https" && url.host == Self.dashboard.host &&
            (url.port == nil || url.port == 443) && (url.path == "/" || url.path == "")
    }

    @objc private func activated() {
        if ready && enabled && !requesting { refresh() }
    }

    func stop() {
        generation = UUID()
        for query in running { store.stop(query) }
        running.removeAll()
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        let origin = message.frameInfo.securityOrigin
        guard message.name == "gymHealth", message.frameInfo.isMainFrame,
              origin.protocol == "https", origin.host == Self.dashboard.host,
              origin.port == 0 || origin.port == 443,
              message.webView === web, trusted(web?.url),
              let raw = message.body as? String,
              let bytes = raw.data(using: .utf8),
              let body = try? JSONSerialization.jsonObject(with: bytes) as? [String: Any],
              let command = body["command"] as? String,
              let profile = body["scope"] as? String,
              let selected = body["fields"] as? [String] else { return }
        if command == "reminders" {
            schedule(body["schedule"] as? [String: Any])
            return
        }
        if command == "barcode", let jpeg = body["jpeg"] as? String, jpeg.count < 1_800_000,
           let scan = body["scan"] as? Int, let data = Data(base64Encoded: jpeg) {
            let token = generation
            DispatchQueue.global(qos: .userInitiated).async {
                let request = VNDetectBarcodesRequest()
                try? VNImageRequestHandler(data: data, options: [:]).perform([request])
                let code = request.results?.compactMap { $0.payloadStringValue }.first ?? ""
                DispatchQueue.main.async { [weak self] in
                    guard let self, self.generation == token, let web = self.web, self.trusted(web.url) else { return }
                    web.callAsyncJavaScript(
                        "if (location.origin === 'https://gym-up-abeokuta.onrender.com' && location.pathname === '/') window.gymHealthResult?.({scan, barcode})",
                        arguments: ["scan":scan, "barcode":code], in: nil, in: .page, completionHandler: nil)
                }
            }
            return
        }
        if command == "lock" { deviceLock.authorize(change: true); return }
        let allowed = Set(metrics.map { $0.0 } + ["sleep", "sessions"])
        stop()
        owner = profile
        ready = true
        fields = allowed.intersection(selected)
        switch command {
        case "ready":
            fields.formIntersection(defaults.stringArray(forKey: "GymUp.HealthFields") ?? [])
            if enabled { refresh() }
        case "connect": requestAccess()
        case "disconnect":
            fields.removeAll()
            defaults.removeObject(forKey: "GymUp.HealthOwner")
            defaults.removeObject(forKey: "GymUp.HealthFields")
            send("off")
        default: break
        }
    }

    private var scheduleToken = UUID()

    private func schedule(_ values: [String: Any]?) {
        let center = UNUserNotificationCenter.current()
        scheduleToken = UUID()
        let token = scheduleToken
        center.removePendingNotificationRequests(withIdentifiers: (0...7).map { "gymup.\($0)" })
        guard let values, values["nativeAlerts"] as? Bool == true else { return }
        center.requestAuthorization(options: [.alert, .sound]) { [weak self] ok, _ in
            DispatchQueue.main.async {
                guard let self, self.scheduleToken == token else { return }
                guard ok else {
                    self.web?.evaluateJavaScript("window.toast?.('Phone notifications are disabled in Settings.')")
                    return
                }
                func add(_ kind: String, day: Int) {
                    guard let time = values[kind] as? String else { return }
                    let parts = time.split(separator: ":").compactMap { Int($0) }
                    guard parts.count == 2, (0...23).contains(parts[0]), (0...59).contains(parts[1]) else { return }
                    var date = DateComponents()
                    date.hour = parts[0]
                    date.minute = parts[1]
                    if day < 7 { date.weekday = day + 1 }
                    let content = UNMutableNotificationContent()
                    content.title = "Gym Up"
                    content.body = day == 7 ? "Ready to log a meal?" : "Review today’s training plan"
                    content.sound = .default
                    let trigger = UNCalendarNotificationTrigger(dateMatching: date, repeats: true)
                    center.add(UNNotificationRequest(identifier: "gymup.\(day)", content: content, trigger: trigger))
                }
                add("meal", day: 7)
                for day in values["days"] as? [Int] ?? [] where (0...6).contains(day) {
                    add("training", day: day)
                }
            }
        }
    }

    private func requestAccess() {
        guard !requesting else { return }
        guard HKHealthStore.isHealthDataAvailable() else { send("error"); return }
        stop()
        requesting = true
        let token = generation
        var requested = Set<HKObjectType>()
        for (key, identifier, _) in metrics where fields.contains(key) {
            if let type = HKObjectType.quantityType(forIdentifier: identifier) { requested.insert(type) }
        }
        if fields.contains("sleep"), let type = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) {
            requested.insert(type)
        }
        if fields.contains("sessions") { requested.insert(HKObjectType.workoutType()) }
        guard !requested.isEmpty else { requesting = false; send("none"); return }
        store.requestAuthorization(toShare: [], read: requested) { [weak self] completed, _ in
            DispatchQueue.main.async {
                guard let self else { return }
                self.requesting = false
                guard self.generation == token else { return }
                guard completed else { self.send("error"); return }
                // Completion means the prompt finished. It does not indicate read permission.
                self.defaults.set(self.owner, forKey: "GymUp.HealthOwner")
                self.defaults.set(Array(self.fields), forKey: "GymUp.HealthFields")
                self.refresh()
            }
        }
    }

    private func refresh() {
        guard enabled, ready, trusted(web?.url) else { return }
        guard HKHealthStore.isHealthDataAvailable() else { send("error"); return }
        stop()
        let token = generation
        let calendar = Calendar.current
        let now = Date()
        let anchor = calendar.startOfDay(for: now)
        guard let start = calendar.date(byAdding: .day, value: -89, to: anchor) else { return }
        let predicate = HKQuery.predicateForSamples(withStart: start, end: now, options: [.strictStartDate])
        let group = DispatchGroup()
        var rows: [String: [String: Double]] = [:]
        var failures = 0

        for (key, identifier, unit) in metrics where fields.contains(key) {
            guard let type = HKObjectType.quantityType(forIdentifier: identifier) else { continue }
            let isWeight = key == "weight"
            let query = HKStatisticsCollectionQuery(quantityType: type, quantitySamplePredicate: predicate,
                options: isWeight ? .mostRecent : key == "heart" ? .discreteAverage : .cumulativeSum, anchorDate: anchor, intervalComponents: DateComponents(day: 1))
            group.enter()
            query.initialResultsHandler = { _, collection, error in
                let formatter = DateFormatter()
                formatter.locale = Locale(identifier: "en_US_POSIX")
                formatter.calendar = Calendar(identifier: .gregorian)
                formatter.timeZone = calendar.timeZone
                formatter.dateFormat = "yyyy-MM-dd"
                var samples: [String: Double] = [:]
                collection?.enumerateStatistics(from: start, to: now) { statistics, _ in
                    let q = isWeight ? statistics.mostRecentQuantity() : key == "heart" ? statistics.averageQuantity() : statistics.sumQuantity()
                    guard let n = q?.doubleValue(for: unit), n.isFinite, n >= 0 else { return }
                    let factor = (key == "distance" || isWeight) ? 100.0 : 1.0
                    samples[formatter.string(from: statistics.startDate)] = (n * factor).rounded() / factor
                }
                let values = samples
                DispatchQueue.main.async {
                    if error != nil { failures += 1 }
                    for (day, value) in values { rows[day, default: [:]][key] = value }
                    group.leave()
                }
            }
            running.append(query)
            store.execute(query)
        }
        for kind in ["sleep", "sessions"] where fields.contains(kind) {
            let type: HKSampleType
            if kind == "sleep" {
                guard let sleep = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) else { continue }
                type = sleep
            } else {
                type = HKObjectType.workoutType()
            }
            group.enter()
            let query = HKSampleQuery(sampleType: type, predicate: predicate, limit: HKObjectQueryNoLimit,
                                      sortDescriptors: nil) { _, samples, error in
                let formatter = DateFormatter()
                formatter.locale = Locale(identifier: "en_US_POSIX")
                formatter.calendar = Calendar(identifier: .gregorian)
                formatter.timeZone = calendar.timeZone
                formatter.dateFormat = "yyyy-MM-dd"
                var result: [String: Double] = [:]
                if kind == "sessions" {
                    var seen = Set<DateInterval>()
                    for sample in samples ?? [] where seen.insert(DateInterval(start: sample.startDate, end: sample.endDate)).inserted {
                        result[formatter.string(from: sample.startDate), default: 0] += 1
                    }
                } else {
                    let asleep = Set([HKCategoryValueSleepAnalysis.asleepUnspecified.rawValue,
                        HKCategoryValueSleepAnalysis.asleepCore.rawValue, HKCategoryValueSleepAnalysis.asleepDeep.rawValue,
                        HKCategoryValueSleepAnalysis.asleepREM.rawValue])
                    let sorted = (samples as? [HKCategorySample] ?? []).filter { asleep.contains($0.value) }
                        .sorted { $0.startDate < $1.startDate }
                    var end = Date.distantPast
                    var seconds: TimeInterval = 0
                    for item in sorted {
                        if item.startDate.timeIntervalSince(end) > 3600 && seconds > 0 {
                            result[formatter.string(from: end), default: 0] += seconds / 60
                            seconds = 0
                        }
                        seconds += max(0, item.endDate.timeIntervalSince(max(item.startDate, end)))
                        end = max(end, item.endDate)
                    }
                    if seconds > 0 { result[formatter.string(from: end), default: 0] += seconds / 60 }
                }
                let values = result
                DispatchQueue.main.async {
                    if error != nil { failures += 1 }
                    for (day, n) in values { rows[day, default: [:]][kind] = n.rounded() }
                    group.leave()
                }
            }
            running.append(query)
            store.execute(query)
        }
        group.notify(queue: .main) { [weak self] in
            guard let self, self.enabled, self.generation == token else { return }
            self.stop()
            self.send(rows.isEmpty ? (failures == self.fields.count ? "error" : "none") : "ready", days: rows)
        }
    }

    // Check both the current URL and the executing document. Never deliver data to a sign-in redirect or frame.
    private func send(_ status: String, days: [String: [String: Double]] = [:]) {
        guard let web, ready, trusted(web.url) else { return }
        let script = """
        if (location.origin === 'https://gym-up-abeokuta.onrender.com'
            && location.pathname === '/' && window === window.top) {
            window.gymHealthResult?.({scope: owner, status, days});
        }
        """
        web.callAsyncJavaScript(script, arguments: ["owner":owner, "status":status, "days":days],
                                in: nil, in: .page, completionHandler: nil)
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        ready = false
        stop()
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        guard (error as NSError).code != NSURLErrorCancelled else { return }
        let alert = UIAlertController(title: "Gym Up couldn’t load",
            message: "Check your internet connection and try again.", preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Retry", style: .default) { [weak webView] _ in
            webView?.load(URLRequest(url: HealthBridge.dashboard))
        })
        webView.window?.rootViewController?.present(alert, animated: true)
    }
}
