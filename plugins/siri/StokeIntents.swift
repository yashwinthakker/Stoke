// Siri and Shortcuts for Stoke, hands-free: "Hey Siri, log food in Stoke". Siri asks what
// you ate or trained, sends it to Stoke's back office (log-anything) with this phone's key,
// asks a follow-up if something is vague ("Which exercises did you do?"), and says what was
// logged: "Logged 2 eggs and toast, 410 calories. 96 grams of protein to go."
// Added to the iOS app by plugins/with-siri.js; the key is saved by modules/stoke-siri.
import AppIntents
import Foundation

@available(iOS 16.0, *)
struct StokeLogResponse: Decodable {
  let kind: String?
  let say: String?
  let question: String?
  let error: String?
}

@available(iOS 16.0, *)
enum StokeBackOffice {
  static func log(key: String, text: String, said: String, logId: String, force: Bool) async throws -> StokeLogResponse {
    let info = Bundle.main.infoDictionary ?? [:]
    guard let base = info["StokeSupabaseURL"] as? String, let apiKey = info["StokeSupabaseKey"] as? String,
      let url = URL(string: "\(base)/functions/v1/log-anything")
    else {
      return StokeLogResponse(kind: nil, say: nil, question: nil, error: "Stoke isn't set up for Siri yet.")
    }
    var request = URLRequest(url: url)
    request.httpMethod = "POST"
    request.timeoutInterval = 25
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.setValue(apiKey, forHTTPHeaderField: "apikey")
    request.setValue(key, forHTTPHeaderField: "x-stoke-siri")
    request.httpBody = try JSONSerialization.data(withJSONObject: [
      "text": text, "said": said, "log_id": logId, "force": force, "source": "siri",
    ])
    let (data, _) = try await URLSession.shared.data(for: request)
    return try JSONDecoder().decode(StokeLogResponse.self, from: data)
  }
}

@available(iOS 16.0, *)
struct LogFoodOrTrainingIntent: AppIntent {
  static var title: LocalizedStringResource = "Log food or training"
  static var description = IntentDescription("Tell Stoke what you ate or trained, in your own words.")
  static var openAppWhenRun: Bool = false

  @Parameter(title: "What you ate or trained", requestValueDialog: IntentDialog("What did you eat or train?"))
  var text: String

  @Parameter(title: "More detail")
  var detail: String?

  @Parameter(title: "Log it again")
  var again: Bool?

  func perform() async throws -> some IntentResult & ProvidesDialog {
    guard let key = UserDefaults.standard.string(forKey: "stoke.siriKey") else {
      return .result(dialog: "Open Stoke once, then ask me again.")
    }
    var all = text
    var latest = text
    var force = false
    // One id for this request, so a retry never logs twice.
    let logId = "s_" + UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(24)
    for _ in 0..<3 {
      let r: StokeLogResponse
      do {
        r = try await StokeBackOffice.log(key: key, text: all, said: latest, logId: String(logId), force: force)
      } catch {
        return .result(dialog: "I couldn't reach Stoke. Nothing was saved.")
      }
      switch r.kind {
      case "logged":
        return .result(dialog: IntentDialog(stringLiteral: r.say ?? "Logged."))
      case "ask":
        let answer = try await $detail.requestValue(IntentDialog(stringLiteral: r.question ?? "Tell me a bit more."))
        all += "\n" + answer
        latest = answer
      case "repeat":
        let yes = try await $again.requestValue(IntentDialog(stringLiteral: r.question ?? "Log it again?"))
        if !yes { return .result(dialog: "Okay, not logged again.") }
        force = true
      case "chat":
        return .result(dialog: "That sounds like a question. Ask it in Stoke's Coach tab.")
      default:
        return .result(dialog: IntentDialog(stringLiteral: r.error ?? "I couldn't log that. Nothing was saved."))
      }
    }
    return .result(dialog: "I couldn't finish that. Open Stoke's Coach tab to log it.")
  }
}

@available(iOS 16.0, *)
struct StokeShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: LogFoodOrTrainingIntent(),
      phrases: [
        "Log food in \(.applicationName)",
        "Tell \(.applicationName) what I ate",
        "Log a meal in \(.applicationName)",
        "Log a workout in \(.applicationName)",
        "Log my training in \(.applicationName)",
      ]
    )
  }
}
