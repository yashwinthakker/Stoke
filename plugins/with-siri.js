// Expo config plugin: adds plugins/siri/StokeIntents.swift (Siri phrases for logging) to the
// iOS app target (App Intents must be compiled into the app itself for Siri to find them),
// and gives Siri the back office's address and public key through Info.plist.
const fs = require('fs');
const path = require('path');
const { IOSConfig, withDangerousMod, withInfoPlist, withXcodeProject } = require('expo/config-plugins');

const FILE = 'StokeIntents.swift';

function withSiri(config) {
  config = withInfoPlist(config, (cfg) => {
    // Public values (the same ones the app uses); set as EAS environment variables.
    cfg.modResults.StokeSupabaseURL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
    cfg.modResults.StokeSupabaseKey = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';
    return cfg;
  });
  config = withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const name = IOSConfig.XcodeUtils.getProjectName(cfg.modRequest.projectRoot);
      const target = path.join(cfg.modRequest.platformProjectRoot, name, FILE);
      fs.copyFileSync(path.join(cfg.modRequest.projectRoot, 'plugins', 'siri', FILE), target);
      return cfg;
    },
  ]);
  return withXcodeProject(config, (cfg) => {
    const name = IOSConfig.XcodeUtils.getProjectName(cfg.modRequest.projectRoot);
    const file = `${name}/${FILE}`;
    if (!cfg.modResults.hasFile(file)) {
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({ filepath: file, groupName: name, project: cfg.modResults });
    }
    return cfg;
  });
}

module.exports = withSiri;
