---
name: pixel-pet
description: >-
  控制复古像素桌宠（Ag Pixel Pet v1.1）：召唤/隐藏桌宠、打开设置与调试模拟器、切换 7 大 48×48 像素角色（抽象丑橘猫/抽象胖蛙/Rust螃蟹/Go地鼠/像素恐龙/卡皮巴拉/团子耳宠）与全明星并行混编、
  切换角色原色与复古单色主题、开启极简专注(Boss)模式、打开双击快捷派活面板、切换排队模式与智能防打扰设置。
---

# Ag Pixel Pet v1.1 控制指南

- 本地控制端口：`http://127.0.0.1:47921`
- 全局显隐快捷键：**`Win + Alt + T`**
- 桌宠快捷交互：
  - **空闲单击**：戳一戳互动（丑橘会飙玩具车、胖蛙会捧腹大笑）
  - **双击任意桌宠**：打开快捷派活浮窗，直接输入指令在 Antigravity 中创建新对话
  - **按住 `Alt`**：空闲防干扰模式下临时定身（显示 `PIN`），方便拖拽或右键菜单

## 常用控制命令（PowerShell）

1. **检查运行状态**：
   ```powershell
   Invoke-RestMethod -Uri "http://127.0.0.1:47921/health" -TimeoutSec 1
   ```
2. **启动桌宠（如果尚未运行）**：
   ```powershell
   schtasks /Run /TN "AgPixelPetLauncher"
   ```
3. **打开设置与调试模拟器 / 快捷派活面板**：
   ```powershell
   Invoke-RestMethod -Uri "http://127.0.0.1:47921/control" -Method Post -Body '{"action":"open-simulator"}' -ContentType "application/json"
   Invoke-RestMethod -Uri "http://127.0.0.1:47921/control" -Method Post -Body '{"action":"quick-dispatch"}' -ContentType "application/json"
   ```
4. **切换 7 大 48×48 像素角色**（`uglycat` / `derpfrog` / `ferris` / `gopher` / `dino` / `capy` / `bitbun`）与全明星并行混编：
   ```powershell
   Invoke-RestMethod -Uri "http://127.0.0.1:47921/control" -Method Post -Body '{"action":"character","value":"uglycat"}' -ContentType "application/json"
   Invoke-RestMethod -Uri "http://127.0.0.1:47921/control" -Method Post -Body '{"action":"allStarMix","value":true}' -ContentType "application/json"
   ```
5. **切换配色模式（`signature` 角色原色 / `retro` 复古单色）与主题（`dmg` / `pocket` / `dark`）**：
   ```powershell
   Invoke-RestMethod -Uri "http://127.0.0.1:47921/control" -Method Post -Body '{"action":"colorMode","value":"signature"}' -ContentType "application/json"
   Invoke-RestMethod -Uri "http://127.0.0.1:47921/control" -Method Post -Body '{"action":"palette","value":"dark"}' -ContentType "application/json"
   ```
6. **智能防打扰进阶（Boss 极简模式 / 前台静默 / 夜间勿扰）与排队模式**：
   - `{"action":"bossMode","value":true}`
   - `{"action":"suppressWhenFocused","value":true}`
   - `{"action":"quietHoursEnabled","value":true}`
   - `{"action":"formation","value":"bottom_lineup" | "right_stack" | "free_scatter"}`
   - `{"action":"antiDisturb","value":"hybrid" | "dodge" | "ghost" | "off"}`
   - `{"action":"scale","value":1.5 | 2 | 2.5}`
   - `{"action":"sound","value":true}` / `{"action":"typingSensor","value":true}` / `{"action":"poke"}`
