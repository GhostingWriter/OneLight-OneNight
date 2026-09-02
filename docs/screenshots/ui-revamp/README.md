# UI 推倒重做 · 验收截图目录

每个 Task 一张（或一组）验收截图，命名 `<任务号>-<主题>.png`。`00-before-*.png` 是推倒前的基线（before），供 Task 11 终审做 before/after 对照。

已知限制：automator `miniProgram.screenshot()` 对 3D 画布内容判读够用；HUD 文字层渲染需人工/真机核验，可用 `page.$('.status')` 等存在性断言兜底。截图有效性粗判：PNG 文件 >30KB 一般有内容（全黑图很小）。

每 Task 通用回归底线：`node scripts/automator-ritual-chain.js` 全链走通、console 无 error、无 `lighter anchor missing` 告警。

## 各任务验收标准

- **T1 设计 tokens 与全局底座**（`tokens.wxss` + `app.wxss` 拟物公共件）：automator 打开 index 截图，确认无样式崩坏，老页面自动吃到新底座（暖黑底/拟物卡上亮下暗描边/金描边按钮）。截图：`01-tokens.png`。
- **T2 环境贴图 + 三点布光 + 构图**（`env.ts` + `stage.ts`）：仪式页截图中**打火机轮廓与金属反光清晰可辨**（即使建模仍丑），烟支有冷暖两面。截图：`02-env-lighting.png`。回归：全链仍通。
- **T3 蓝盒一次性机建模重做**（`geo.ts` + `bluebox.ts`）：一眼认出便利店一次性打火机——透明蓝壳+白色内胆+金属头组；倒角处有连续高光；搓轮有滚花纹；`wheel`/`wick` 锚点齐全无告警。截图：`03-bluebox.png`。
- **T4 黄铜信使建模重做**（`brassCourier.ts`）：一眼认出煤油防风机——铰链盖+孔阵烟囱+油棉机身+侧油窗；黄铜拉丝反射可见；lid 开合动画仍工作（铰链语义保持）、锚点无告警。截图：`04-brass.png`。
- **T5 烟支建模重做**（`textures.ts` + `cigaretteMesh.ts`）：三段式可辨（水松纸滤嘴纹理/接装纸金圈/纸身罗纹），燃锥是锥台不是球；`emberTipWorld()` 语义未动，侧流烟仍从锥尖发射。截图：`05-cigarette.png`。
- **T6 烟雾体积感升级**（`particleCore.ts` + `particles.ts`）：SMOKE 阶段吐烟瞬间烟团有可见内部絮状结构与粒子间旋转差异，不再是均匀圆点；帧率目测无明显掉帧（峰值预算 800 内）。截图：`06-smoke.png`。
- **T7 仪式页 HUD 重做**：品牌区/衬线大字 phase/竖排警示/燃烧进度条齐备（HUD 文字层需人工或断言兜底核验），且**不挡手势**——全覆盖层 `pointer-events:none` 是硬约束，全链脚本必须原样通过。截图：`07-hud-strike.png`、`07-hud-smoke.png`。
- **T8 index 页重做**：无系统导航栏（自定义导航），顶部状态行细字、Hero 产品卡有产品感（CSS 拟物烟支）、CTA 金描边；年龄门弹出与确认流程回归正常。截图：`08-index.png`。
- **T9 locker 陈列室重做**：陈列卡有收藏感（稀有度色条 common 灰/rare 烟青/epic 金 + 衬线名称），按钮文案与之前逐字一致，选烟/加油/换打火机操作回归正常。截图：`09-locker.png`。
- **T10 ashtray 烟蒂时间线重做**：左侧竖线时间线 + 余烬色节点，每蒂含时间/场景名/口数秒数，可读且有"墓志铭"气质；空态文案保留。截图：`10-ashtray.png`（先跑一次仪式链归档一条记录保证有数据）。
- **T11 终验收 + 回归**：全链脚本一次通过且 console 干净；`npx jest` 全绿；包体对照 P0 基线几乎无增长；`ui-revamp/` 全部 before/after 交 image-reader 逐张判读（对照竞品 smoke.jpg），未达标项回炉对应 Task。

## 截图工具

```bash
# 可复用截图：reLaunch 到指定页 → 处理年龄门 → 截图
node scripts/automator-shot.js /pages/index/index docs/screenshots/ui-revamp/00-before-index.png
```

前置：开发者工具自动化通道已开（`cli.bat auto --project <repo>/miniprogram --auto-port 9420`，路径用正斜杠）。
