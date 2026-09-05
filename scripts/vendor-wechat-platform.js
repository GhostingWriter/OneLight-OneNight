// 一次性 vendor 脚本：three-platformize 的 WechatPlatform + libs 依赖树 → src/render/wechat-platform/
// 动机：DevTools 构建 npm 产物只认 index.js（单文件 UMD），'three-platformize/src/WechatPlatform' 深路径
// 在 miniprogram_npm 里不存在，必须 vendor 进源码树。
// 变换：1) 每文件加来源注释 + @ts-nocheck  2) '../libs/X' 相对引用改 './X'（拍平到同目录）
// 3) .js → .ts（项目 es6:false 不转译 ESM，靠 TS 编译器按 tsconfig module:CommonJS 转成 require）
// 4) XMLHttpRequest.ts 追加跨 realm ArrayBuffer 归一化补丁（模拟器 fs.readFile 返回异 realm
//    ArrayBuffer，上游 instanceof 判 false 会 JSON.stringify 毁数据）——重跑本脚本后需用
//    Edit 重新应用该补丁（见 git 历史或直接改本脚本内嵌）
// 运行：node scripts/vendor-wechat-platform.js
const fs = require('fs');
const path = require('path');

const SRC_ROOT = path.resolve(__dirname, '..', 'miniprogram', 'node_modules', 'three-platformize', 'src');
const DST_ROOT = path.resolve(__dirname, '..', 'miniprogram', 'src', 'render', 'wechat-platform');

const FILES = [
  ['WechatPlatform/index.js', 'index.ts'],
  ['WechatPlatform/XMLHttpRequest.js', 'XMLHttpRequest.ts'],
  ['libs/URL.js', 'URL.ts'],
  ['libs/Blob.js', 'Blob.ts'],
  ['libs/atob.js', 'atob.ts'],
  ['libs/EventTarget.js', 'EventTarget.ts'],
  ['libs/DOMParser.js', 'DOMParser.ts'],
  ['libs/TextDecoder.js', 'TextDecoder.ts'],
  ['libs/copyProperties.js', 'copyProperties.ts'],
  ['libs/base64-arraybuffer.js', 'base64-arraybuffer.ts'],
  ['libs/xml-parser.js', 'xml-parser.ts'],
];

const HEADER = (src) => [
  `// vendored from three-platformize@1.133.3 ${src}（见 scripts/vendor-wechat-platform.js）`,
  '// @ts-nocheck —— 上游为无类型 JS，仅改 import 路径（../libs/X → ./X）',
  '',
  '',
].join('\n');

fs.mkdirSync(DST_ROOT, { recursive: true });
for (const [src, dst] of FILES) {
  let code = fs.readFileSync(path.join(SRC_ROOT, src), 'utf8');
  const n0 = (code.match(/'\.\.\/libs\//g) || []).length;
  code = code
    .split("'../libs/EventTarget.js'").join("'./EventTarget'")
    .split("'../libs/").join("'./")
    .split("'./EventTarget.js'").join("'./EventTarget'");
  fs.writeFileSync(path.join(DST_ROOT, dst), HEADER(src) + code);
  console.log('vendored', dst, 'libs-rewrite:', n0);
}
console.log('done ->', DST_ROOT);
