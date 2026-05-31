const { withAppBuildGradle, withGradleProperties } = require('@expo/config-plugins');

/** Release APK: только arm64-v8a (реальные телефоны). Эмулятор x86 не входит в APK. */
function withPhoneArm64Only(config) {
  config = withGradleProperties(config, (mod) => {
    const items = mod.modResults.filter(
      (item) => !(item.type === 'property' && item.key === 'reactNativeArchitectures'),
    );
    items.push({
      type: 'property',
      key: 'reactNativeArchitectures',
      value: 'arm64-v8a',
    });
    mod.modResults = items;
    return mod;
  });

  config = withAppBuildGradle(config, (mod) => {
    let c = mod.modResults.contents;
    const ndkBlock = `
        ndk {
            abiFilters "arm64-v8a"
        }`;
    if (c.includes('abiFilters')) {
      c = c.replace(/ndk\s*\{[^}]*\}/s, ndkBlock.trim());
    } else {
      c = c.replace(/defaultConfig\s*\{/, `defaultConfig {${ndkBlock}`);
    }
    mod.modResults.contents = c;
    return mod;
  });

  return config;
}

module.exports = withPhoneArm64Only;
