# 素材许可登记（音效）

本项目全部音效均为**自合成**：使用 ffmpeg 7.1 程序化合成（噪声源/正弦源 + 滤镜链），
无任何第三方音频素材，故无第三方版权约束，可任意使用与分发。

> 备注：原计划从 CC0 音源（freesound 等）获取采样，但无头环境下无法通过其认证下载，
> 改为 ffmpeg 程序化合成。自合成即零第三方许可依赖。

| 文件 | 用途 | 来源 | 生成参数 | 许可 |
|---|---|---|---|---|
| `miniprogram/assets/sfx/wheel.mp3` | 火石沙沙（搓轮） | ffmpeg 程序化合成（本项目自制） | `anoisesrc=white:duration=0.18:amplitude=0.8`；`highpass=f=2800,lowpass=f=9000,volume=0.7,afade=t=out:st=0.05:d=0.13`；mono 44100Hz libmp3lame 96k | 无第三方版权约束 |
| `miniprogram/assets/sfx/lighter-open.mp3` | 开盖叮（金属叮声） | ffmpeg 程序化合成（本项目自制） | `sine=1975Hz:0.7s` + `sine=2960Hz:0.7s` 两正弦 `amix=inputs=2`；`volume=0.5,afade=t=out:st=0.03:d=0.6,aecho=0.6:0.3:500:0.25`；mono 44100Hz libmp3lame 96k | 无第三方版权约束 |
| `miniprogram/assets/sfx/inhale.mp3` | 吸气（棕噪声起落） | ffmpeg 程序化合成（本项目自制） | `anoisesrc=brown:duration=1.1:amplitude=0.9`；`lowpass=f=750,afade=t=in:d=0.35,afade=t=out:st=0.6:d=0.5,volume=1.4`；mono 44100Hz libmp3lame 96k | 无第三方版权约束 |
| `miniprogram/assets/sfx/exhale.mp3` | 呼气（清晰） | ffmpeg 程序化合成（本项目自制） | `anoisesrc=pink:duration=1.2:amplitude=0.9`；`lowpass=f=1400,highpass=f=300,afade=t=in:d=0.08,afade=t=out:st=0.35:d=0.8,volume=1.2`；mono 44100Hz libmp3lame 96k | 无第三方版权约束 |
| `miniprogram/assets/sfx/exhale-soft.mp3` | 轻呼（更柔更长） | ffmpeg 程序化合成（本项目自制） | `anoisesrc=pink:duration=1.8:amplitude=0.9`；`lowpass=f=900,highpass=f=300,afade=t=in:d=0.08,afade=t=out:st=0.5:d=1.2,volume=0.7`；mono 44100Hz libmp3lame 96k | 无第三方版权约束 |
| `miniprogram/assets/sfx/ash-fall.mp3` | 灰落沙沙（弹灰） | ffmpeg 程序化合成（本项目自制） | `anoisesrc=white:duration=0.45:amplitude=0.5`；`highpass=f=4500,lowpass=f=11000,volume=0.4,afade=t=out:st=0.08:d=0.35`；mono 44100Hz libmp3lame 96k | 无第三方版权约束 |
| `miniprogram/assets/sfx/stub.mp3` | 掐灭捻熄（研磨+熄声） | ffmpeg 程序化合成（本项目自制） | `anoisesrc=brown:duration=0.9:amplitude=1`；`lowpass=f=600,highpass=f=80,volume=1.5,afade=t=in:d=0.05,afade=t=out:st=0.3:d=0.55`；mono 44100Hz libmp3lame 96k | 无第三方版权约束 |
| `miniprogram/assets/sfx/car-rain.mp3` | 雨夜车内白噪（循环环境声） | ffmpeg 程序化合成（本项目自制） | `anoisesrc=pink:duration=12:amplitude=0.55`；`lowpass=f=2400,highpass=f=150,volume=0.9,afade=t=in:d=0.4,afade=t=out:st=11.6:d=0.4`；mono 44100Hz libmp3lame 96k；池内 `loop=true` | 无第三方版权约束 |
