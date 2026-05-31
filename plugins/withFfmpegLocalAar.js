const {
  withProjectBuildGradle,
  withAppBuildGradle,
} = require('@expo/config-plugins');

const AAR_NAME = 'ffmpeg-kit-full-gpl';

/** Локальный ffmpeg-kit AAR в android/libs (см. tools/download-ffmpeg-aar.mjs). */
function withFfmpegLocalAar(config) {
  config = withProjectBuildGradle(config, (mod) => {
    let c = mod.modResults.contents;
    const flatDirLine = 'flatDir { dirs "$rootDir/libs" }';
    if (!c.includes('flatDir { dirs "$rootDir/libs"')) {
      c = c.replace(
        /allprojects\s*\{\s*repositories\s*\{/,
        `allprojects {\n  repositories {\n    ${flatDirLine}`,
      );
    }
    c = c.replace(/flatDir\s*\{\s*dirs\s*'\$rootDir\/libs'\s*\}/g, flatDirLine);
    if (c.includes('ffmpegKitPackage')) {
      c = c.replace(/\s*ffmpegKitPackage\s*=\s*'[^']*'\s*\n/, '\n');
    }
    mod.modResults.contents = c;
    return mod;
  });

  config = withAppBuildGradle(config, (mod) => {
    let c = mod.modResults.contents;
    const repoBlock = `
repositories {
    flatDir {
        dirs "\${rootProject.projectDir}/libs"
    }
}
`;
    if (!c.includes('rootProject.projectDir}/libs')) {
      c = c.replace(/dependencies\s*\{/, `${repoBlock}\ndependencies {`);
    }
    const depBlock = `
    // ffmpeg-kit (local AAR, Maven retired)
    implementation(name: '${AAR_NAME}', ext: 'aar')
    implementation 'com.arthenica:smart-exception-java:0.2.1'
`;
    if (!c.includes(AAR_NAME)) {
      c = c.replace(/dependencies\s*\{/, `dependencies {${depBlock}`);
    }
    mod.modResults.contents = c;
    return mod;
  });

  return config;
}

module.exports = withFfmpegLocalAar;
