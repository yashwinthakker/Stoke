// Release check for the phone bundle: builds the iOS JavaScript bundle and fails if it contains code
// known to crash on iPhone at load time. Run before every TestFlight build:
//   node scripts/check-ios-bundle.mjs
import { execSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Each entry: text that only appears in the bad code, and why it crashes.
const BANNED = [
  ['THREE_CJS_DEPRECATED', "three.js's CommonJS build calls process.emitWarning, which doesn't exist on iPhone (build 14 crash)"],
];

const out = mkdtempSync(join(tmpdir(), 'ios-bundle-'));
try {
  execSync(`npx expo export --platform ios --output-dir ${out} --no-bytecode --no-minify`, { stdio: 'ignore' });
  const dir = join(out, '_expo/static/js/ios');
  const bundle = readdirSync(dir)
    .filter((f) => f.endsWith('.js'))
    .map((f) => readFileSync(join(dir, f), 'utf8'))
    .join('\n');
  const found = BANNED.filter(([marker]) => bundle.includes(marker));
  for (const [marker, why] of found) console.error(`FAIL ${marker}: ${why}`);
  if (found.length) process.exit(1);
  console.log(`ok: iOS bundle is free of ${BANNED.length} known launch crash(es)`);
} finally {
  rmSync(out, { recursive: true, force: true });
}
