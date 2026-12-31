// Stops a build that still holds one of Bitwarden's own pictures (their trademark).
// rebrand.mjs and the text checks cannot see pictures, so a tray icon or installer picture that
// comes back with an upstream merge would otherwise ship unnoticed.
//
// Run it after rebrand.mjs:  node watchdesk/scripts/check-pictures.mjs
//
// Each hash is upstream's original. A file fails when it is missing or still has that content.
// If upstream redraws a picture, its new version has a new hash: add it here after each merge.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const UPSTREAM = {
  "apps/browser/src/images/at-risk-password-carousel/generate_password.dark.png":
    "78cd1b82b33ea66d6dd8d81547e0fba9aa325cc4b737ee208141660f61c7fd55",
  "apps/browser/src/images/at-risk-password-carousel/generate_password.light.png":
    "5ba67fd24740f702e770864c2c9aa62e05447c5c929b2409ff75345e27cba879",
  "apps/browser/src/images/at-risk-password-carousel/review_at-risk_logins.dark.png":
    "332ce4ef9a198887a7c0bd3b1816002dbfd720a59bc6177ee3cd7693be3aa753",
  "apps/browser/src/images/at-risk-password-carousel/review_at-risk_logins.light.png":
    "65b656f2e99b7d40ef5066c83379a6aef8f8be89b4f2586408ed8d1a2825cbaa",
  "apps/browser/src/images/at-risk-password-carousel/update_login.dark.png":
    "5fe53ca6f8e836a359f979bc723cf8de7b4fca9475823f33cff7cb5ce5ec6af3",
  "apps/browser/src/images/at-risk-password-carousel/update_login.light.png":
    "e80af45dcea38dfa3d2217b36135ad24c84c3a5dc950c2e110e4bc6eee4d28d1",
  "apps/browser/src/images/berry19.png":
    "6254b027077b0e91b1e1a761e5a025e794c1e5069467580683712550eaca0b8b",
  "apps/browser/src/images/berry38.png":
    "1b2b97d04a1b8c8fab9c66c71b3cd3df11758c57ba83c081dd114a037a826a96",
  "apps/browser/src/images/icon128.png":
    "98c340b8ab05ae178c69ee7255e61aa52ca260489504679e82e23d40e28ce1f5",
  "apps/browser/src/images/icon128_gray.png":
    "92de563dfe722aab1fdeacd45a1b64a6b1fcb2ad991cf4a46fa9b35a5d738523",
  "apps/browser/src/images/icon16.png":
    "f4572ad871b56841081f3a43d8104a220b6bbf17014bb9d7550bd4e1bce0dce4",
  "apps/browser/src/images/icon16_gray.png":
    "5e046056debb332f289ad48eeee115d9457b9c3a2303968a0209ddc78524fbe7",
  "apps/browser/src/images/icon19.png":
    "cbd88df794c426c4aca90e28001de18f1e32f304ee241b626519f157bf60d00e",
  "apps/browser/src/images/icon19_gray.png":
    "0632ad3e18ad6d768e170db18e7ab37908a0f8e58c355c02154b7936ed3eace0",
  "apps/browser/src/images/icon19_locked.png":
    "4a4ca162f1bf2d1c0f184572c9bf7cd084f92693dc8f6ad9c6973def58401744",
  "apps/browser/src/images/icon32.png":
    "c7d317bf20c4a3c2e69f05f643d59b6f8bed7af112034934a9eb9178aeb5294b",
  "apps/browser/src/images/icon32_gray.png":
    "392bab82e93489daefc9c41cbe85f100addb62d49e606a06612f215163eca4a8",
  "apps/browser/src/images/icon38.png":
    "99b6464d69d5b6dc72acfa809684a149395feb591494b460ba0697ef5ef180c7",
  "apps/browser/src/images/icon38_gray.png":
    "ffa39dca78a748675f95da2485707a1a95a30916c9f46467aab6351f34534654",
  "apps/browser/src/images/icon38_locked.png":
    "d0bc8ecf7beb7ed2e59715b3c77ca20b80c1d28030c0392b2a4458766a2d7b97",
  "apps/browser/src/images/icon48.png":
    "a71166b99f7737be57560fe6e2dc4d00846b745bda33e00aa4682325beca8fbd",
  "apps/browser/src/images/icon48_gray.png":
    "f3fa137086651941d81cf49bbdedbdef1b29e0c068aa66ab870839de1b34c323",
  "apps/browser/src/images/icon96.png":
    "b82270052e1c2fe6a92dc7c1e0c8d096bc4df017d98800fc7059d444c0214bb8",
  "apps/browser/src/images/icon96_gray.png":
    "3e37b503f6234c882edd61b3152f02c53fb083fd2912545b120bed05cae6edd3",
  "apps/browser/src/images/new-experience/new-experience.dark.png":
    "5e695148b15e0e96fbedd0f234033e866cc666264921eb77a7542cfb399164c7",
  "apps/browser/src/images/new-experience/new-experience.light.png":
    "b0b097f3d7ec5c5ce4b4e861eb93a4b1befa0d0aed63d902360a2f399b7fbad9",
  "apps/desktop/resources/icon.ico":
    "710691973710efcfbbe44ae329dd5678492f91eae74229879a0e612219a49a56",
  "apps/desktop/resources/icon.png":
    "54b11428ba61a04c71d8529142dfc618c0f0d61142da1dea1929c49bc65eb9ae",
  "apps/desktop/resources/installerSidebar.bmp":
    "35176dd40612d7542af49b10e7ed927f25b4ab4a935bb4597909beed8d1cacf8",
  "apps/desktop/resources/windows_plugin_authenticator_config.stable.json":
    "c45cdde58ffb0f7889b131982f3eda754e098068e1a07ec319916c192d226167",
  "apps/desktop/resources/windows_plugin_authenticator_logo_dark.stable.svg":
    "a42511a08a2d22ced10e8ea4881b07fd9b6b8901140a7dc40443e5d712dde038",
  "apps/desktop/resources/windows_plugin_authenticator_logo_light.stable.svg":
    "2d3782b57045d56b4bf86b97f86749e769d044b7bf0a787f30dcf41803a173f5",
  "apps/desktop/src/images/icon-highlight.png":
    "f9912252d6189bbbebb5b2291d1628254d336dc22d516a9730e2059e1dbf62aa",
  "apps/desktop/src/images/icon-highlight@2x.png":
    "84a8b7300fed6c6f9895e15b6944dd71b2c0768e24708540d07d2f6b34faacb3",
  "apps/desktop/src/images/icon-template.png":
    "20a9aaf188d063fa7527d092d4d6e05d74ddd5de8826d6fad258f030bfdfc288",
  "apps/desktop/src/images/icon-template@2x.png":
    "1dfbad5f745fcd390736122f7d70c18721239754f798ef66b8fbad734b672c2d",
  "apps/desktop/src/images/icon.ico":
    "d9e6f89904f6c97a45ad7f873e0d7776c3d5d990524a0dd934c912d019689115",
  "apps/desktop/src/images/icon.png":
    "e83932f2fa77ba4aa00433e7319e378aaea65daba673307a1c8c9ec017e6d4c6",
  "apps/desktop/src/images/icon_dev.png":
    "a718406e76cde27db42d7c98aeb0695061939915e9f39545312bca50cfde52e1",
  "apps/desktop/src/images/logo-dark@2x.png":
    "e53450c73d2b6d1e2e1e1cd6d4f51334aced74eaac6b12a342ffa06e944e5c81",
  "apps/desktop/src/images/logo-white@2x.png":
    "9f8a7b03e98dbe82224cf2faccbd3db2f89bb2f597d9a4fa24e9739f87db8c8c",
  "apps/desktop/src/images/new-experience/new-experience.dark.png":
    "30e5ad4b7c2926ed6d58bf9a984a3f5669a5c22865156e8f30148724a7116ff7",
  "apps/desktop/src/images/new-experience/new-experience.light.png":
    "21f8d52a29eacb569ed71b1853e43215c43c05c6c35e1ddbeebc151dcb1e1447",
};

const problems = [];
for (const [file, hash] of Object.entries(UPSTREAM)) {
  const full = path.join(ROOT, file);
  if (!existsSync(full)) {
    problems.push(`${file}: missing`);
  } else if (createHash("sha256").update(readFileSync(full)).digest("hex") === hash) {
    problems.push(`${file}: still Bitwarden's picture`);
  }
}

if (problems.length > 0) {
  process.stderr.write(`${problems.join("\n")}\n`);
  process.exit(1);
}
process.stdout.write(`${Object.keys(UPSTREAM).length} pictures checked, all WatchDesk's.\n`);
