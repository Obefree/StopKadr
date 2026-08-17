const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

const isApkBuild =
  process.env.STOPKADR_APK_BUILD === '1' ||
  process.argv.some((a) => String(a).includes('export:embed'));
const wasmStub = path.resolve(__dirname, 'src/export/mp4WasmExport.stub.ts');

if (isApkBuild) {
  const defaultResolve = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    if (
      moduleName === './mp4WasmExport' ||
      moduleName.endsWith('/mp4WasmExport') ||
      moduleName.endsWith('\\mp4WasmExport')
    ) {
      return { type: 'sourceFile', filePath: wasmStub };
    }
    if (moduleName.startsWith('@ffmpeg/')) {
      return { type: 'empty' };
    }
    if (defaultResolve) {
      return defaultResolve(context, moduleName, platform);
    }
    return context.resolveRequest(context, moduleName, platform);
  };
}

module.exports = config;
