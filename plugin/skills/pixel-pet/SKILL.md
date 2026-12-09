---
name: pixel-pet
description: >-
  控制复古像素桌宠（Ag Pixel Pet）：召唤/隐藏桌宠、打开设置与调试模拟器、切换 GameBoy 豆绿 / Pocket 暖灰 / 暗黑单色色板、
  切换底部横排 / 右侧纵队 / 自由散落排队模式、调整空闲防干扰模式与 8-bit 提示音。
---

# Ag Pixel Pet 控制指南

- 本地控制端口：`http://127.0.0.1:47921`
- 全局显隐快捷键：**`Win + Alt + T`**
- 防干扰定身键：按住 **`Alt`** 键即可让空闲避让中的宠物临时定身（显示 `PIN`），方便点击、拖拽或右键菜单。

## 常用控制命令（PowerShell）

1. **检查运行状态**：
   ```powershell
   Invoke-RestMethod -Uri "http://127.0.0.1:47921/health" -TimeoutSec 1
   ```
2. **启动桌宠（如果尚未运行）**：
   ```powershell
   schtasks /Run /TN "AgPixelPetLauncher"
   ```
   若计划任务未注册，可直接通过桌面端启动脚本或项目目录运行 `npm start` / `npm run dev`。
3. **打开设置与调试模拟器窗口**：
   ```powershell
   Invoke-RestMethod -Uri "http://127.0.0.1:47921/control" -Method Post -Body '{"action":"open-simulator"}' -ContentType "application/json"
   ```
4. **切换复古色板**（`dmg` / `pocket` / `dark`）：
   ```powershell
   Invoke-RestMethod -Uri "http://127.0.0.1:47921/control" -Method Post -Body '{"action":"palette","value":"dark"}' -ContentType "application/json"
   ```
5. **切换多宠物排队模式**（`bottom_lineup` / `right_stack` / `free_scatter`）：
   ```powershell
   Invoke-RestMethod -Uri "http://127.0.0.1:47921/control" -Method Post -Body '{"action":"formation","value":"right_stack"}' -ContentType "application/json"
   ```
6. **切换空闲防干扰模式**（`hybrid` / `dodge` / `ghost` / `off`）：
   ```powershell
   Invoke-RestMethod -Uri "http://127.0.0.1:47921/control" -Method Post -Body '{"action":"antiDisturb","value":"hybrid"}' -ContentType "application/json"
   ```
7. **显隐、缩放（`2` / `3`）、8-bit 提示音与输入聆听开关**：
   - `{"action":"show" | "hide" | "toggle" | "quit"}`
   - `{"action":"scale","value":3}`
   - `{"action":"sound","value":true}`
   - `{"action":"typingSensor","value":true}`
