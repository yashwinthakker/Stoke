// Saves the per-phone key Siri uses to log to Stoke (see plugins/siri/StokeIntents.swift,
// which reads it). Siri's intents run inside the Stoke app, so the app's own settings are
// shared with them; nothing leaves the phone except to Stoke's back office.
import ExpoModulesCore

public class StokeSiriModule: Module {
  public func definition() -> ModuleDefinition {
    Name("StokeSiri")

    Function("setKey") { (key: String?) in
      if let key, !key.isEmpty {
        UserDefaults.standard.set(key, forKey: "stoke.siriKey")
      } else {
        UserDefaults.standard.removeObject(forKey: "stoke.siriKey")
      }
    }

    Function("hasKey") { () -> Bool in
      UserDefaults.standard.string(forKey: "stoke.siriKey") != nil
    }
  }
}
