const {
  withDangerousMod,
  withAndroidManifest,
} = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");

/**
 * Expo config plugin that replaces auto-generated Android launcher icons
 * with custom pre-made icons from assets/android/res/.
 *
 * This copies all mipmap-* folders (foreground, background, monochrome, launcher)
 * and the adaptive icon XML into the native android project during prebuild.
 * It also removes the roundIcon attribute from the manifest since the custom
 * icon set uses adaptive icons for all shapes.
 */
function withCustomAndroidIcons(config) {
  // Step 1: Use withDangerousMod to copy icon files
  config = withDangerousMod(config, [
    "android",
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      const sourceResDir = path.join(projectRoot, "assets", "android", "res");
      const targetResDir = path.join(
        projectRoot,
        "android",
        "app",
        "src",
        "main",
        "res"
      );

      const densities = [
        "mipmap-hdpi",
        "mipmap-mdpi",
        "mipmap-xhdpi",
        "mipmap-xxhdpi",
        "mipmap-xxxhdpi",
        "mipmap-anydpi-v26",
      ];

      for (const density of densities) {
        const srcDir = path.join(sourceResDir, density);
        const destDir = path.join(targetResDir, density);

        if (!fs.existsSync(srcDir)) {
          continue;
        }

        // Create destination directory if it doesn't exist
        if (!fs.existsSync(destDir)) {
          fs.mkdirSync(destDir, { recursive: true });
        }

        // For pixel-density folders, remove any existing auto-generated icon files first
        if (density !== "mipmap-anydpi-v26") {
          const existingFiles = fs.readdirSync(destDir);
          for (const file of existingFiles) {
            if (file.startsWith("ic_launcher")) {
              fs.unlinkSync(path.join(destDir, file));
            }
          }
        }

        // Copy all files from source to destination
        const files = fs.readdirSync(srcDir);
        for (const file of files) {
          const srcFile = path.join(srcDir, file);
          const destFile = path.join(destDir, file);

          if (fs.statSync(srcFile).isFile()) {
            fs.copyFileSync(srcFile, destFile);
          }
        }
      }

      // Remove ic_launcher_round.xml if it exists (we don't use separate round icons)
      const roundXml = path.join(
        targetResDir,
        "mipmap-anydpi-v26",
        "ic_launcher_round.xml"
      );
      if (fs.existsSync(roundXml)) {
        fs.unlinkSync(roundXml);
      }

      console.log(
        "✅ Custom Android icons copied from assets/android/res/ to native project"
      );

      return config;
    },
  ]);

  // Step 2: Use withAndroidManifest to properly remove roundIcon attribute
  // This runs at the correct time in Expo's modification pipeline
  config = withAndroidManifest(config, (config) => {
    const manifest = config.modResults;
    const application = manifest.manifest.application?.[0];

    if (application?.$) {
      // Remove the android:roundIcon attribute
      delete application.$["android:roundIcon"];
    }

    return config;
  });

  return config;
}

module.exports = withCustomAndroidIcons;
