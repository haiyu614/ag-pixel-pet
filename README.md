# Ag Pixel Pet — Antigravity 复古像素桌宠

复古拓麻歌子 / GameBoy 像素风（32×32）Google Antigravity 桌面伴侣，专为**多任务主宠与子代理分层分裂、多色区分、Plan 实时进度像素对话框、10s 自动睡觉/躲猫猫、边缘探身、零键录打字聆听和空闲鼠标智能防干扰**设计。

## 核心特性

1. **复古拓麻歌子 / GameBoy 像素引擎（32×32）**：
   - 整数倍最近邻锐利缩放（`2x` 64px / `3x` 96px），内置 3 套基础主题：**GameBoy 经典豆绿**、**Pocket 暖灰**、**暗黑单色**。
   - 13 种像素动作状态：`idle`、`nap`、`peekaboo`、`listening`、`thinking`、`reading`、`dancing`、`running`、`alert`、`celebrate`、`dodge`、`edge_peek` 及分裂/合体粒子与可选 WebAudio 8-bit 提示音。
2. **多任务主宠 + 子代理分层分裂与多色区分**：
   - 并行对话以 `1.0x` 主尺寸配 `#1`、`#2` 编号徽标，自动分配 **6 套低饱和复古配色**（经典豆绿 / 复古青蓝 / 拓麻琥珀 / 复古珊瑚 / 复古淡紫 / 复古薄荷），同屏绝不撞色。
   - 子代理/Swarm 以 `0.72x` 迷你尺寸配 `1a`、`1b` 徽标与虚线括号紧跟所属主宠成组，并继承主任务同色系，一眼区分主任务数与子代理归属。
   - 支持**底部任务栏横排（默认）**、**右侧贴边纵队**、**自由散落**；超过 5 个主任务组自动折叠为队尾 `+N` 像素徽章；遇报错或需要确认时，对应分身在队列中**向前出列半步**提醒。
3. **实时同步 Plan 规划进度**：
   - 通过 Antigravity `hooks.json` 极速旁路捕获 `update_steps`、`update_focus` 及 Plan Markdown artifact 清单。
   - **双态像素 RPG 对话框**：默认单行紧凑气泡（`[2/5] 当前步骤` + 像素分段进度条），悬停或点击展开完整步骤清单并一键切回 Antigravity 窗口。
4. **10s 低占屏休眠 & 边缘探身姿势**：
   - 无事件持续 **10 秒** 后，桌宠自动随机进入 **蜷缩睡觉（`nap`）** 或 **躲猫猫（`peekaboo`）** 形态，并同步收缩命中区以减少占屏与误触；任何新事件/打字/点击立即唤醒。
   - 靠近屏幕左/右边缘时自动吸附边框并切换为**半身探身姿势（`edge_peek`）**。
5. **空闲智能防干扰 & 零键录输入聆听**：
   - 无任务时默认启用混合防干扰：鼠标快速划过原地半透明穿透，附近停留 > 0.4s 礼貌让路；按住 **`Alt`** 键立即定身（显示 `PIN`）方便拖拽或右键；全屏应用自动隐藏。
   - 本地原生 `WinSensor.exe`（Windows 内置 `csc.exe` 零依赖编译）仅统计 1.5s 滑动窗口的击键时间节拍，**绝不读取或存储任何键值/字符**，仅当 Antigravity 在前台时触发侧耳倾听动画，可在设置中随时关闭。

## 快速开始（Windows 10/11）

环境要求：Node.js 18+（Windows 已自带 `.NET Framework 4.x csc.exe`，无需额外安装编译工具链）。

```powershell
git clone https://github.com/haiyu614/ag-pixel-pet.git
cd ag-pixel-pet

# 1. 安装依赖（国内网络可加镜像环境变量）
npm install

# 2. 编译 Win32 传感器（内置 csc.exe，零依赖）
npm run build:sensor

# 3. 部署 Antigravity 插件到 ~/.gemini/config/plugins/ag-pixel-pet/
npm run install:plugin

# 4. 启动桌宠并打开设置与调试模拟器
npm run dev

# 5. 运行自动化测试
npm test
```

## 常用操作

- **显隐切换**：全局快捷键 `Win + Alt + T`，或右键系统托盘图标。
- **定身抓取**：空闲防干扰模式下按住 `Alt` 键即可定身，随时拖拽或右键打开菜单。
- **调试模拟器**：右键桌宠或双击系统托盘图标，可一键预览打字聆听、5 步 Plan 推进、子代理分裂、多色并行主任务（含 `+N` 折叠）、睡觉/躲猫猫、边缘探身、报错出列与庆祝合体。

## License

MIT © [haiyu614](https://github.com/haiyu614)
