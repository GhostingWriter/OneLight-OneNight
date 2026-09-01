# Spike S2 — img2threejs 打火机资产（程序化兜底）

**日期：** 2026-09-01
**结论：** 采取计划 Step 3 程序化兜底路径，资产已落地并通过类型检查与测试流水线。

## 路径决策

- 计划 Step 2 的 AI 生成管线（img2threejs 工具）在本执行环境**不可用**（工具未安装，且 headless 环境无法补充安装）。
- 按计划预先定义的兜底方案，执行 **Step 3 程序化黄铜煤油打火机**，作为主路径落地：`miniprogram/src/render/assets/brassCourier.ts`。

## 资产结构（代码核验）

`createBrassCourier()` 返回 `THREE.Group`，命名子节点已在代码中核验存在：

- `body`（下半壳，黄铜）
- `lid`（上盖 Group，铰链位于顶部 y=0.75，绕 X 轴开合）— 供 Step 4 演示动画及后续 Task B5 开合驱动使用
- `chimney`（防风罩，暗黄铜）
- `wick`（灯芯）
- `wheel`（火石轮，钢色）— 供后续滚轮点火交互驱动使用

## Step 4 页面验证

`miniprogram/pages/index/index.ts` 以打火机替换 S1 立方体：自转 `rotation.y += dt * 0.8`，上盖 `Math.sin(t / 400)` 门控约每 2 秒开合一次（`-Math.PI * 0.55`）；保留 fps 计数、c77ac16 修正后的 DPR/尺寸逻辑（`setPixelRatio(dpr)` + 逻辑尺寸 `setSize(..., false)` + 逻辑相机宽高比）与守卫式 `getCanvas`。

## 遗留（Deferred）

- **参考图**：`design/assets/brass-courier-ref.png` 待补 —— AI 生图在 headless 执行环境外由 controller 统一 deferred；`design/assets/` 目录已建并附 README 说明。
- **视觉验收**：模拟器（微信开发者工具）+ 真机目验无法在 headless 环境完成，deferred 给用户在微信开发者工具中打开项目页目验（旋转、开合、帧率显示）。

## Post-review fixes

评审后修正三处几何/材质问题：wheel 由 (0.28,0.5,0) 移至 (0.54,0.5,0)（原先完全嵌入 body 不可见，现半嵌出 +X 侧面的经典火石轮侧装）；wick 由 y=0.66 抬至 y=0.80（原先完全没入实心 chimney，现尖端高出罩顶约 0.08，兼作有效火焰锚点）；brass metalness 0.9→0.65、brassDark 0.85→0.7（r133 legacy 光照 + 无 envMap 下高金属度会导致背光面近黑）。

