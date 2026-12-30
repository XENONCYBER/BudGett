const { readFile, writeFile } = require("node:fs/promises");
const { createRequire } = require("node:module");
const { dirname, join } = require("node:path");
const { withDangerousMod } = require("expo/config-plugins");

const originalSetup = "blurView.setupWith(dimezisBlurTarget)";
// Preserve Dimezis's default scale and omit its extra grain overlay draw on Android.
const setupWithoutNoise = "blurView.setupWith(dimezisBlurTarget, eightbitlab.com.blurview.BlurController.DEFAULT_SCALE_FACTOR, false)";

module.exports = config => withDangerousMod(config, ["android", async config => {
  const requireFromProject = createRequire(join(config.modRequest.projectRoot, "package.json"));
  const blurPackage = dirname(requireFromProject.resolve("expo-blur/package.json"));
  const sourcePath = join(blurPackage, "android/src/main/java/expo/modules/blur/ExpoBlurView.kt");
  const source = await readFile(sourcePath, "utf8");
  if (source.includes(setupWithoutNoise)) return config;
  if (source.split(originalSetup).length !== 2) {
    throw new Error("expo-blur's Android setup changed. Review withAndroidNavigationBlur before building.");
  }
  await writeFile(sourcePath, source.replace(originalSetup, setupWithoutNoise));
  return config;
}]);
