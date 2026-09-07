# 借个火

微信小程序与 Three.js 驱动的每日点烟仪式。当前版本包含首页、藏品室、烟灰缸和完整的
`PICK → STRIKE → LIGHT → SMOKE → STUB → ARCHIVE` 仪式链。

## 项目结构

- `miniprogram/pages/`：首页、藏品室、烟灰缸。
- `miniprogram/pkg-ritual/`：仪式页和烟灰缸运行时模型。
- `miniprogram/pkg-model-*/`：按款式拆分的打火机运行时模型分包。
- `miniprogram/src/domain/`：库存、配额、烟支和打火机领域逻辑。
- `miniprogram/src/game/`：存档、导演状态机、手势与音频。
- `miniprogram/src/render/`：Three.js 场景、模型、烟雾、火焰与粒子系统。
- `glb/`：用户提供的高精度源模型，使用 Git LFS；不要从运行时压缩文件反向修改。
- `scripts/`：模型构建和微信开发者工具自动化验收脚本。

## 本地开发

```powershell
npm install
npm --prefix miniprogram install
npx tsc --noEmit
npm test -- --runInBand
```

在微信开发者工具中导入仓库根目录；`project.config.json` 已将小程序根目录指向
`miniprogram/`。首次打开后执行“工具 → 构建 npm”。

## 模型资产

运行时模型统一从 `glb/` 中的源文件生成：

```powershell
pwsh -File scripts/build-model-assets.ps1
```

构建会执行 weld、按资产需要减面、量化与纹理缩放，并确保每个模型分包中的 GLB
不超过 1.9 MB。原生 5 万面模型会跳过二次减面；打火机仅将 baseColor 转为 JPEG，
normal 与 metallicRoughness 保留 PNG，避免金属高光和雕花细节出现有损压缩伪影。
运行时火焰由 `miniprogram/src/render/flameEffect.ts` 生成。

## 自动化验收

微信开发者工具以自动化端口 `9420` 启动后，可运行：

```powershell
node scripts/automator-ui-v2.js
node scripts/automator-model-assets.js
node scripts/automator-ritual-v2.js gesture
node scripts/automator-ritual-v2.js fallback
node scripts/automator-ritual-v2.js early
node scripts/automator-flame-check.js engraved
```

精选验收截图位于 `docs/screenshots/ui-v2/`、`docs/screenshots/model-runtime/` 和
`docs/screenshots/lighter-flame.png`。其他过程截图默认被忽略。

## 已知开发者工具问题

微信基础库 3.17.2 在当前 Windows 开发者工具中会间歇触发内部
`getPageTypeById` / `FLOW_ALLOC_NODE_ID` 异常。项目调试基线固定为 3.16.2；
真机预览与上传前仍需用目标正式基础库完成兼容验证。
