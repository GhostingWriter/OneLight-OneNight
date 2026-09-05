// vendored from three-platformize@1.133.3 libs/Blob.js（见 scripts/vendor-wechat-platform.js）
// @ts-nocheck —— 上游为无类型 JS，仅改 import 路径（../libs/X → ./X）

export default class Blob {
  constructor(parts, options) {
    this.parts = parts;
    this.options = options;

    // 目前仅适配如下
    // var blob = new Blob([bufferView], { type: source.mimeType });
    // sourceURI = URL.createObjectURL(blob);

    // var base64 = ArrayBufferToBase64(bufferView);
    // var url = `data:${options.type};base64,${base64}`;
  }
}
