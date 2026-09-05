// vendored from three-platformize@1.133.3 libs/copyProperties.js（见 scripts/vendor-wechat-platform.js）
// @ts-nocheck —— 上游为无类型 JS，仅改 import 路径（../libs/X → ./X）

export default function copyProperties(target, source) {
  for (let key of Object.getOwnPropertyNames(source)) {
    if (key !== 'constructor' && key !== 'prototype' && key !== 'name') {
      let desc = Object.getOwnPropertyDescriptor(source, key);
      Object.defineProperty(target, key, desc);
    }
  }
}
