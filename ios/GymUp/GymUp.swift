import SwiftUI
import WebKit
import HealthKit

@main
struct GymUpApp: App {
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            ZStack {
                Color(red: 0.965, green: 0.965, blue: 0.957).ignoresSafeArea()
                DashboardView()
                    .privacySensitive()
                    .opacity(phase == .active ? 1 : 0)
            }
            .preferredColorScheme(.light)
        }
    }
}

private struct DashboardView: UIViewRepresentable {
    func makeCoordinator() -> HealthBridge { HealthBridge() }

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
    private let enabledKey = "GymUp.HealthReadEnabled"
    private var generation = UUID()
    private var ready = false
    private var requesting = false
    private var running: [HKQuery] = []

    private var enabled: Bool {
        get { UserDefaults.standard.bool(forKey: enabledKey) }
        set { UserDefaults.standard.set(newValue, forKey: enabledKey) }
    }

    // Keys match the dashboard. Quantities are read-only, grouped by local calendar day.
    private let metrics: [(String, HKQuantityTypeIdentifier, HKUnit)] = [
        ("steps", .stepCount, .count()),
        ("active", .activeEnergyBurned, .kilocalorie()),
        ("distance", .distanceWalkingRunning, .meterUnit(with: .kilo)),
        ("exercise", .appleExerciseTime, .minute()),
        ("weight", .bodyMass, .gramUnit(with: .kilo))
    ]

    override init() {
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
              let command = message.body as? String else { return }
        switch command {
        case "ready":
            ready = true
            if enabled { refresh() }
        case "connect": requestAccess()
        case "disconnect":
            enabled = false
            stop()
            send("off")
        default: break
        }
    }

    private func requestAccess() {
        guard !requesting else { return }
        guard HKHealthStore.isHealthDataAvailable() else { send("error"); return }
        stop()
        requesting = true
        let token = generation
        let requested: Set<HKObjectType> = Set(metrics.compactMap {
            HKObjectType.quantityType(forIdentifier: $0.1) as HKObjectType?
        })
        store.requestAuthorization(toShare: [], read: requested) { [weak self] completed, _ in
            DispatchQueue.main.async {
                guard let self else { return }
                self.requesting = false
                guard self.generation == token else { return }
                guard completed else { self.send("error"); return }
                // Completion means the prompt finished. It does not indicate read permission.
                self.enabled = true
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

        for (key, identifier, unit) in metrics {
            guard let type = HKObjectType.quantityType(forIdentifier: identifier) else { continue }
            let isWeight = key == "weight"
            let query = HKStatisticsCollectionQuery(quantityType: type, quantitySamplePredicate: predicate,
                options: isWeight ? .mostRecent : .cumulativeSum, anchorDate: anchor, intervalComponents: DateComponents(day: 1))
            group.enter()
            query.initialResultsHandler = { _, collection, error in
                let formatter = DateFormatter()
                formatter.locale = Locale(identifier: "en_US_POSIX")
                formatter.calendar = Calendar(identifier: .gregorian)
                formatter.timeZone = calendar.timeZone
                formatter.dateFormat = "yyyy-MM-dd"
                var samples: [String: Double] = [:]
                collection?.enumerateStatistics(from: start, to: now) { statistics, _ in
                    let q = isWeight ? statistics.mostRecentQuantity() : statistics.sumQuantity()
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
        group.notify(queue: .main) { [weak self] in
            guard let self, self.enabled, self.generation == token else { return }
            self.stop()
            self.send(rows.isEmpty ? (failures == self.metrics.count ? "error" : "none") : "ready", days: rows)
        }
    }

    // Check both the current URL and the executing document. Never deliver data to a sign-in redirect or frame.
    private func send(_ status: String, days: [String: [String: Double]] = [:]) {
        guard let web, ready, trusted(web.url) else { return }
        let script = """
        if (location.origin === 'https://gym-up-abeokuta.onrender.com'
            && location.pathname === '/' && window === window.top) {
            window.gymHealthResult?.({status, days});
        }
        """
        web.callAsyncJavaScript(script, arguments: ["status":status, "days":days],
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
