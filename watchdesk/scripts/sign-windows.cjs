// Signs the Windows app with ICON's certificate. electron-builder calls this for every file it
// wants signed: the app, its helpers, the uninstaller and the installer itself.
//
// The key is in Certum's cloud. SimplySign Desktop, signed in on the building PC, makes the
// certificate available to signtool, so there is no key file or password here. The certificate is
// named by WATCHDESK_SIGN_THUMBPRINT; without it nothing is signed, which is what ordinary builds do.
//
// WATCHDESK_SIGNTOOL can give the path of signtool.exe when it isn't on PATH.
const { execFileSync } = require("node:child_process");

function signArgs(file, thumbprint) {
  // SHA-256 and a timestamp, so a signature outlives the certificate.
  const timestamp = ["/tr", "http://timestamp.digicert.com", "/td", "SHA256"];
  return ["sign", "/sha1", thumbprint, "/fd", "SHA256", ...timestamp, file];
}

exports.signArgs = signArgs;

exports.default = async function sign(configuration) {
  const thumbprint = process.env.WATCHDESK_SIGN_THUMBPRINT;
  if (!thumbprint) {
    return;
  }
  if (!/^[0-9A-Fa-f]{40}$/.test(thumbprint)) {
    throw new Error("WATCHDESK_SIGN_THUMBPRINT must be 40 hexadecimal characters");
  }
  const tool = process.env.WATCHDESK_SIGNTOOL || "signtool.exe";

  // The timestamp server or the cloud key can fail for a moment. An unsigned file must never slip
  // through, so the last failure stops the build.
  const attempts = 3;
  for (let attempt = 1; ; attempt++) {
    try {
      execFileSync(tool, signArgs(configuration.path, thumbprint), { stdio: "inherit" });
      return;
    } catch (error) {
      if (attempt === attempts) {
        throw new Error(
          `could not sign ${configuration.path}: ${error.message}. Is SimplySign Desktop signed in?`,
        );
      }
      await new Promise((resolve) => setTimeout(resolve, attempt * 5000));
    }
  }
};
