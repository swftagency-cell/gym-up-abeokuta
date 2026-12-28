import SwiftUI
import WebKit
import HealthKit
import LocalAuthentication
import UserNotifications
import Vision

@MainActor
private final class DeviceLock: ObservableObject {
    @Published var loading = true
    @Published var edgeReady = false
    @Published var appearance: ColorScheme?
    @Published var locked = UserDefaults.standard.bool(forKey: "GymUp.Lock")
    private var checking = false
    var enabled: Bool { UserDefaults.standard.bool(forKey: "GymUp.Lock") }

    func background() { locked = enabled }
    func authorize(change: Bool = false, onChange: ((Bool) -> Void)? = nil) {
        guard !checking, change || locked else { return }
        let context = LAContext()
        let prompt = change ? (enabled ? "Disable Gym Up app lock" : "Enable Gym Up app lock") : "Unlock Gym Up"
        checking = true
        context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: prompt) { passed, _ in
            DispatchQueue.main.async {
                self.checking = false
                guard passed else { return }
                if change {
                    UserDefaults.standard.set(!self.enabled, forKey: "GymUp.Lock")
                    onChange?(self.enabled)
                }
                self.locked = UIApplication.shared.applicationState == .background && self.enabled
            }
        }
    }
}

private final class AlertRouter: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    static weak var bridge: HealthBridge?
    static var pending: String?
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completion: @escaping (UNNotificationPresentationOptions) -> Void) {
        completion([.banner,.sound])
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completion: @escaping () -> Void) {
        let page = response.notification.request.content.userInfo["page"] as? String
        DispatchQueue.main.async {
            if let page, ["Nutrition","Workouts"].contains(page) {
                Self.pending = page
                Self.bridge?.openAlert()
            }
            completion()
        }
    }
}

@main
struct GymUpApp: App {
    @UIApplicationDelegateAdaptor(AlertRouter.self) private var alerts
    @Environment(\.scenePhase) private var phase

    @StateObject private var deviceLock = DeviceLock()
    var body: some Scene {
        WindowGroup {
            ZStack {
                Color(uiColor: .systemBackground).ignoresSafeArea()
                DashboardView(deviceLock: deviceLock)
                    .ignoresSafeArea(.container, edges: deviceLock.edgeReady ? .vertical : [])
                    .privacySensitive()
                    .opacity(phase == .active && !deviceLock.locked ? 1 : 0)
                    .allowsHitTesting(!deviceLock.locked && phase == .active)
                    .accessibilityHidden(deviceLock.locked || phase != .active)
                if (deviceLock.loading || deviceLock.locked || phase != .active) {
                    VStack(spacing: 24) {
                        Path { path in
                            for x in [0.0, 13.0] {
                                path.move(to: CGPoint(x:x,y:33))
                                path.addLine(to: CGPoint(x:x+13,y:5))
                                path.addLine(to: CGPoint(x:x+22,y:5))
                                path.addLine(to: CGPoint(x:x+9,y:33))
                                path.closeSubpath()
                            }
                            path.move(to: CGPoint(x:26,y:33))
                            path.addLine(to: CGPoint(x:36,y:12))
                            path.addLine(to: CGPoint(x:41,y:22))
                            path.addLine(to: CGPoint(x:36,y:33))
                            path.closeSubpath()
                        }.fill(Color(red:1,green:0.35,blue:0.11))
                            .frame(width:41,height:38).scaleEffect(1.6)
                        if deviceLock.locked {
                            Button("Unlock Gym Up") { deviceLock.authorize() }.buttonStyle(.borderedProminent).tint(.orange)
                        } else if phase == .active {
                            ProgressView().accessibilityLabel("Loading Gym Up")
                        }
                    }.frame(maxWidth:.infinity,maxHeight:.infinity).background(Color(uiColor:.systemBackground))
                }
            }
            .preferredColorScheme(deviceLock.appearance)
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
        let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""
        let build = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? ""
        let settings = "window.gymUpVersion=11;window.gymUpLockEnabled=\(deviceLock.enabled);window.gymUpBuild='\(version) (\(build))'"
        config.userContentController.addUserScript(WKUserScript(source:settings, injectionTime:.atDocumentStart, forMainFrameOnly:true))
        AlertRouter.bridge = bridge
        config.allowsInlineMediaPlayback = true
        let web = WKWebView(frame: .zero, configuration: config)
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.alwaysBounceVertical = true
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
        if command == "testAlert" {
            let center = UNUserNotificationCenter.current()
            let content = UNMutableNotificationContent()
            content.title = "Gym Up"
            content.body = "Your test reminder arrived."
            content.sound = .default
            content.userInfo = ["page":"Workouts"]
            let trigger = UNTimeIntervalNotificationTrigger(timeInterval:5, repeats:false)
            Task {
                guard await center.notificationSettings().authorizationStatus == .authorized else {
                    _ = try? await web?.evaluateJavaScript("window.toast?.('Allow notifications in iPhone Settings first.')")
                    return
                }
                do {
                    try await center.add(UNNotificationRequest(identifier:"gymup.test",content:content,trigger:trigger))
                    _ = try? await web?.evaluateJavaScript("window.toast?.('Test scheduled in 5 seconds')")
                } catch { _ = try? await web?.evaluateJavaScript("window.toast?.('Could not schedule a test')") }
            }
            return
        }
        // Expand only when the loaded shell supports safe-area padding.
        if command == "appearance", let theme = body["theme"] as? String,
           ["System", "Dark", "Light"].contains(theme), let dark = body["dark"] as? Bool,
           let web, let insets = web.window?.safeAreaInsets {
            deviceLock.appearance = theme == "System" ? nil : (theme == "Dark" ? .dark : .light)
            web.underPageBackgroundColor = dark
                ? UIColor(red: 18/255, green: 20/255, blue: 18/255, alpha: 1)
                : UIColor(red: 246/255, green: 246/255, blue: 244/255, alpha: 1)
            web.evaluateJavaScript("""
                document.documentElement.style.setProperty('--phone-top', '\(insets.top)px');
                document.documentElement.style.setProperty('--phone-bottom', '\(insets.bottom)px');
                """) { [weak self] _, error in
                if error == nil { self?.deviceLock.edgeReady = true }
            }
            return
        }
        if command == "selection" {
            UISelectionFeedbackGenerator().selectionChanged()
            return
        }
        if command == "routeReady" { openAlert(); return }
        if command == "reminders" {
            schedule(body["schedule"] as? [String: Any], explicit: body["explicit"] as? Bool ?? true, request: body["request"] as? Int ?? 0)
            return
        }
        if command == "barcode", let jpeg = body["jpeg"] as? String, jpeg.count < 1_800_000,
           let scan = body["scan"] as? Int, let data = Data(base64Encoded: jpeg) {
            let token = generation
            DispatchQueue.global(qos: .userInitiated).async { [weak self] in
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
        if command == "lock" {
            deviceLock.authorize(change:true) { [weak self] enabled in
                guard let self, let web = self.web, self.trusted(web.url) else { return }
                web.callAsyncJavaScript("window.gymUpLockState?.(enabled)",arguments:["enabled":enabled],
                                        in:nil,in:.page,completionHandler:nil)
            }
            return
        }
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

    func openAlert() {
        guard ready, let web, trusted(web.url), let page = AlertRouter.pending else { return }
        AlertRouter.pending = nil
        web.callAsyncJavaScript("window.gymUpRoute?.(page)",arguments:["page":page],in:nil,in:.page,completionHandler:nil)
    }

    private var scheduleTask: Task<Void, Never>?
    private func schedule(_ values: [String: Any]?, explicit: Bool, request: Int) {
        // Serialize replacements so a late authorization response can't restore a signed-out schedule.
        let previous = scheduleTask
        previous?.cancel()
        scheduleTask = Task { [weak self] in
            await previous?.value
            guard let self, !Task.isCancelled else { return }
            let center = UNUserNotificationCenter.current()
            let pending = await center.pendingNotificationRequests()
            guard !Task.isCancelled else { return }
            let old = pending.map(\.identifier).filter { $0.hasPrefix("gymup.") && $0 != "gymup.test" }
            @MainActor func report(_ result: String) {
                guard !Task.isCancelled, let web = self.web, self.trusted(web.url) else { return }
                web.callAsyncJavaScript("window.gymUpDelivery?.(request,result)",
                    arguments: ["request":request,"result":result], in:nil, in:.page, completionHandler:nil)
            }
            guard let values, values["nativeAlerts"] as? Bool == true else {
                center.removePendingNotificationRequests(withIdentifiers: old)
                center.removePendingNotificationRequests(withIdentifiers:["gymup.test"])
                center.removeAllDeliveredNotifications()
                report("off")
                return
            }
            var status = await center.notificationSettings().authorizationStatus
            if status == .notDetermined && explicit {
                _ = try? await center.requestAuthorization(options: [.alert,.sound])
                status = await center.notificationSettings().authorizationStatus
            }
            guard !Task.isCancelled else { return }
            guard status == .authorized || status == .provisional else {
                center.removePendingNotificationRequests(withIdentifiers: old)
                report("denied")
                return
            }
            let now = Date()
            var cal = Calendar(identifier:.gregorian)
            cal.timeZone = .current
            let days = values["days"] as? [Int] ?? []
            let done = values["done"] as? [String:Bool] ?? [:]
            var requests = [UNNotificationRequest]()
            for offset in 0..<28 {
                guard let day = cal.date(byAdding:.day,value:offset,to:now) else { continue }
                for kind in ["training","meal"] {
                    if offset == 0 && done[kind] == true { continue }
                    if kind == "training" && !days.contains(cal.component(.weekday,from:day)-1) { continue }
                    guard let time = values[kind] as? String else { continue }
                    if values["quiet"] as? Bool == true, let from = values["from"] as? String,
                       let to = values["to"] as? String,
                       (from <= to ? time >= from && time < to : time >= from || time < to) { continue }
                    let parts = time.split(separator:":").compactMap { Int($0) }
                    guard parts.count == 2, (0...23).contains(parts[0]), (0...59).contains(parts[1]) else { continue }
                    var date = cal.dateComponents([.year,.month,.day],from:day)
                    date.hour = parts[0]
                    date.minute = parts[1]
                    guard let fire = cal.date(from:date), fire > now, cal.component(.hour,from:fire) == parts[0] else { continue }
                    let content = UNMutableNotificationContent()
                    content.title = "Gym Up"
                    content.body = kind == "meal" ? "Ready to log a meal?" : "Review today’s training plan"
                    content.sound = .default
                    content.userInfo = ["page":kind == "meal" ? "Nutrition" : "Workouts"]
                    let trigger = UNCalendarNotificationTrigger(dateMatching:date,repeats:false)
                    let id = "gymup.\(kind).\(Int(fire.timeIntervalSince1970))"
                    requests.append(UNNotificationRequest(identifier:id,content:content,trigger:trigger))
                }
            }
            let desired = Set(requests.map(\.identifier))
            center.removePendingNotificationRequests(withIdentifiers:old.filter { !desired.contains($0) })
            do {
                for item in requests where !old.contains(item.identifier) {
                    guard !Task.isCancelled else { return }
                    try await center.add(item)
                }
                report("scheduled")
            } catch {
                center.removePendingNotificationRequests(withIdentifiers:Array(desired))
                report("error")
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

    // Keep documents from other sites out of the Health-enabled dashboard.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if trusted(url) && action.targetFrame?.isMainFrame == true {
            decisionHandler(.allow)
            return
        }
        if url.scheme == "blob" && action.shouldPerformDownload {
            decisionHandler(.allow)
            return
        }
        decisionHandler(.cancel)
        if action.navigationType == .linkActivated && action.sourceFrame.isMainFrame &&
           ["https","mailto","tel"].contains(url.scheme ?? "") && !deviceLock.locked {
            UIApplication.shared.open(url)
        }
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        deviceLock.loading = true
        deviceLock.edgeReady = false
        ready = false
        stop()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        deviceLock.loading = false
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        self.webView(webView, didFailProvisionalNavigation:navigation, withError:error)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        guard (error as NSError).code != NSURLErrorCancelled else { return }
        deviceLock.loading = false
        let alert = UIAlertController(title: "Gym Up couldn’t load",
            message: "Check your internet connection and try again.", preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Retry", style: .default) { [weak webView] _ in
            webView?.load(URLRequest(url: HealthBridge.dashboard))
        })
        webView.window?.rootViewController?.present(alert, animated: true)
    }
}
