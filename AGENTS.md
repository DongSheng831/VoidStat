# VoidStat — 项目架构与开发规范

## 1. 产品定位
一款极轻量、纯黑 OLED 极简风格的 Windows 磁盘可视化与内存管理桌面客户端，核心亮点为 SpaceSniffer 风格的「套娃式」嵌套矩形树图（Nested Matryoshka Treemap）与无损内存整理。

## 2. 技术栈锁定（不可擅自更换）
- **桌面框架**：Tauri v2 + Rust（禁止使用 Electron）
- **前端栈**：React 18 + TypeScript + Vite + Tailwind CSS + Lucide Icons
- **Rust 核心依赖**：
  - `sysinfo`：枚举所有物理/逻辑/移动/网络盘符，以及实时内存与进程监控
  - `jwalk` + `rayon`：多线程高速目录扫描与体积汇总
  - `trash`：暂存清理舱默认移入系统回收站（严禁默认直接物理删文件）
  - `windows` (windows-rs)：调用 Windows API 实现 Working Set 无损内存瘦身
  - `tauri-plugin-global-shortcut`：注册全局快捷键唤出 Mini HUD

## 3. 视觉与交互红线
- **UI 基准**：严格对齐 `@prototype/VoidStat.jsx` 的配色、布局与交互体验。
- **色彩**：纯黑 OLED 底色 `#000000`、卡片 `#0B0B0E`、细线边框 `rgba(255,255,255,0.08)`，禁止高饱和彩虹配色。
- **排版**：所有容量、百分比、读写与内存数字必须使用等宽数字（`font-mono tabular-nums`）。
- **核心视图**：默认视图必须是递归嵌套的「套娃式矩形树图」，支持「全部磁盘全景视图」、层级深度切换（1/2/3/4/自动）、面包屑下钻、悬停祖先链高亮、拖拽至底部暂存清理舱。

## 4. 前后端 IPC 契约约定
- 磁盘扫描必须通过 Tauri Event 流式推送进度与中间树结构，禁止阻塞主线程。
- 所有发往前端的树节点按体积降序排列，超过阈值（如单目录子节点 > 200）时自动将极小文件聚合为 `"Other small files"` 节点，防止渲染卡顿。
- 涉及文件删除时，必须二次校验路径非系统根目录（如 `C:\`、`C:\Windows`）。

## 5. 每次改动的验证标准
- Rust 改动后必须执行 `cargo check` 确保零错误。
- 前端改动后必须执行 `npm run build` 确保 TypeScript 与 Vite 编译通过。