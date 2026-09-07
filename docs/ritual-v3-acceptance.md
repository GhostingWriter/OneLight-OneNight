# Ritual V3 验收清单

> 分支：`feat/ritual-v3-choreography`  
> PR：#1 `Ritual V3 — cinematic choreography and direct manipulation`

V3 的目标不是增加玩法，而是把仪式页从“固定 3D 陈列 + HUD”改成“当前动作驱动的分镜”。领域状态仍保持 `PICK → STRIKE → LIGHT → SMOKE → STUB → ARCHIVE`。

## 1. 总体设计规则

1. 屏幕中心属于当前动作，不属于某件固定物品。
2. 同一镜头最多一个视觉主体 + 一个交互目标。
3. 不需要的器物退出画面，而不是缩小后继续挤在场景里。
4. 用户拖动哪个可见物件，哪个物件就必须真实移动。
5. 仪式越深入，界面越少；热区存在于交互层，不画给用户看。

## 2. 分镜验收

### OPENING（约 1.05s）

- 烟与打火机共同出现，构成安静静物，而不是左右商品陈列。
- 烟是一条斜向视觉线，打火机完整出现。
- 烟灰缸不可见。
- 只显示场景 opening copy；此时输入锁定。

### PICK_OBJECT

- 烟退向边缘，只保留“今晚这一支还在”的存在感。
- 打火机成为主体。
- 轻触打火机即可进入下一阶段，不依赖发光圆圈。

### STRIKE_CLOSEUP

- 构图中心从“完整打火机”切到火轮本身。
- 打火机允许部分出画，优先保证火轮足够大、可操作。
- 沿火轮向上划触发点火。

### LIGHT_COMPOSE / LIGHT_CONTACT

- 火苗处于画面中部附近，成为动作中心。
- 烟以强透视朝屏幕纵深收短，不能横跨屏幕与打火机抢空间。
- 手指从烟头开始拖动时，3D 烟必须真实跟手，跟手系数约 72%，保留重量感。
- 接近火苗后产生磁吸：烟头自动对位、一次轻震、火光略增强。
- 稳住约 390ms 后点燃，不显示进度环。

### LIGHT → SMOKE 主角交接

- 点燃瞬间先保留约 260ms，让视觉从火苗转移到烟头红点。
- 随后打火机向画面外退场，而不是缩在角落长期做配角。
- 烟旋回更易识别的斜向特写并成为唯一主体。

### SMOKE_HERO

- 主画面不显示 `烟灰 xx% / 燃烧 xx% / x口` 等模拟器 HUD。
- 主动作只有：按住吸气，松开呼出。
- 松开后自动产生柔和呼气烟，不需要额外 swipe。
- 轻点烟头仍可弹灰，但它只是次级自然动作，不占主提示。

### STUB_REVEAL / STUB_CONTACT

- SMOKE 阶段烟灰缸默认不可见。
- 用户明确向下拖烟时，烟灰缸随拖拽进度从屏幕底部进入。
- 烟头进入烟灰缸目标区后自动进入接触构图。
- 按住约 560ms 完成熄灭；不再要求画半圈。
- 完成沿用现有 heavy haptic / stub 音效并进入 ARCHIVE。

## 3. UI 验收

主路径只允许：

- 顶部退出与很轻的场景/阶段信息；
- 底部一行瞬时操作提示；
- 用户主动点“操作帮助”后才出现 fallback 控件；
- 最终 summary 与离开确认。

主路径不应再出现：

- 发光 hotspot / hitbox；
- burn progress；
- 烟灰百分比；
- 常驻口数；
- 常驻玻璃操作面板；
- “更多动作”直接占据画面。

## 4. 三支仪式盒验收

烟盒语义从“普通烟盒里只剩三支”改为“本来就为三支设计的夜间仪式盒”。

检查：

- 比 V2 更高、更窄、更薄；
- 薄壁与窄倒角只在光照下出现一道高光，不读作塑料收纳盒；
- 内部是浅托盘 + 三个明确槽位，不再由厚实锡箔实体填满盒腔；
- 三支烟严格等距，中间只轻微抬高；
- 正面去腰封和重装饰，只留小徽记、名称与极轻品牌文字；
- 首页/藏品室的烟盒不再依赖旧 pack PNG：`object-poster` 使用原生 V3 case 构图，因此不同设备缩放时结构一致。

## 5. 屏幕矩阵

至少人工看一次：

| 逻辑尺寸 | 重点 |
| --- | --- |
| 375×667 | 小屏 STRIKE 火轮不能被裁；底部提示不顶到物件 |
| 390×844 | 主基准尺寸，完整走一遍 |
| 393×852 | 检查 LIGHT 烟/火苗间距与纵深感 |
| 430×932 | 大屏不能因为空白过多又变成商品陈列 |

所有尺寸都检查：顶部胶囊安全区、LIGHT 接触点、SMOKE 烟头、STUB 烟灰缸均在可操作区域。

## 6. 自动验证

GitHub CI 执行：

```bash
npm ci
npm ci --prefix miniprogram
npx tsc --noEmit
npm test -- --runInBand
node --check scripts/automator-ritual-v3.js
python3 -m py_compile scripts/build-ui-posters.py
```

本地微信开发者工具启动 automation 端口后，可运行：

```bash
node scripts/automator-ritual-v3.js
```

该脚本不使用固定屏幕坐标，而是通过 `debugHotspots()` 获取真实 3D 投影锚点，按 V3 动作链完成 `OPENING → PICK → STRIKE → LIGHT direct drag → SMOKE hold/release → STUB drag/hold → ARCHIVE`。

**验证边界：** GitHub CI 能验证 TypeScript、Jest 与支持脚本语法；微信 Canvas/GLB/真机触摸最终视觉与手感仍必须在微信开发者工具或真机上验收。PR 在这一步之前保持 Draft，不自动合并 `master`。

## 7. 本 PR 明确不改

- 存档 schema
- 烟票经济
- 库存/每日配额
- Director 的领域阶段链
- 打火机 GLB 分包策略
- 藏品室整体信息架构
- 烟灰缸记录页整体重做

这些不与本轮仪式分镜重构耦合，避免 V3 PR 变成全产品重写。
