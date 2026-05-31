module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      [
        'babel-preset-expo',
        {
          // @ffmpeg/ffmpeg uses import.meta (wasm) — нужно для release bundle / Hermes
          unstable_transformImportMeta: true,
        },
      ],
    ],
  };
};
