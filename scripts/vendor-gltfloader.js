// 一次性 vendor 脚本：three-platformize 官方仓库 examples/jsm/loaders/GLTFLoader.js
// （本地 npm 包 1.133.3 的 tarball 不含 examples/jsm，官方 GitHub master 有）
// 变换仅三处：1) 头部加来源注释 2) import 指向 'three-platformize' 3) 文件名 .js 保持（ESM 语法，DevTools 直接打包）
// 运行：node scripts/vendor-gltfloader.js（源 GLB loader 代码来自上游，不经人工转写）
const fs = require('fs');
const path = require('path');

const SRC = path.join(require('os').tmpdir(), 'gltfloader-tp.js');
const DST = path.resolve(__dirname, '..', 'miniprogram', 'src', 'render', 'GLTFLoader.ts');

let code = fs.readFileSync(SRC, 'utf8');
const before = (code.match(/three\.module\.js/g) || []).length;
code = code.split("from '../../../build/three.module.js'").join("from 'three-platformize'");
const after = (code.match(/three\.module\.js/g) || []).length;
if (before !== 2 || after !== 0) {
  throw new Error(`import 改写数量异常: ${before} -> ${after}（上游文件结构变了，人工核对）`);
}
const header = [
  '// vendored from deepkolos/three-platformize@master examples/jsm/loaders/GLTFLoader.js（r133 平台化版）',
  '// 本地 npm 包 tarball 不含此文件；改写点仅 import 指向 three-platformize（见 scripts/vendor-gltfloader.js）',
  '// @ts-nocheck —— 上游为无类型 JS，DevTools 只转译不查型；jest 不引入本文件',
  '',
  '',
].join('\n');
fs.writeFileSync(DST, header + code);
console.log('vendored', DST, 'lines:', header.split('\n').length + code.split('\n').length - 2, 'bytes:', (header + code).length);
