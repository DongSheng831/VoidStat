# VoidStat

> 纯黑 OLED 极简风格的 Windows 磁盘空间可视化与内存管理桌面客户端。

[![Latest Release](https://img.shields.io/github/v/release/DongSheng831/VoidStat?style=for-the-badge&label=%E6%9C%80%E6%96%B0%E7%89%88%E6%9C%AC&color=22d3ee)](https://github.com/DongSheng831/VoidStat/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/DongSheng831/VoidStat/total?style=for-the-badge&label=%E6%80%BB%E4%B8%8B%E8%BD%BD%E9%87%8F&color=a855f7)](https://github.com/DongSheng831/VoidStat/releases)
[![Platform](https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-0078D6?style=for-the-badge&logo=windows)](https://github.com/DongSheng831/VoidStat/releases/latest)

基于 **Tauri v2 + Rust + React 18 + TypeScript + Vite + Tailwind CSS** 构建，核心提供 SpaceSniffer 风格的「套娃式」嵌套矩形树图（Nested Matryoshka Treemap）与 Windows Working Set 无损内存瘦身。

---

## 📥 立即下载 Windows 安装包（免编译，开箱即用）

> 👉 **[点击这里前往最新版下载页（GitHub Releases）](https://github.com/DongSheng831/VoidStat/releases/latest)** ｜ [查看全部历史版本](https://github.com/DongSheng831/VoidStat/releases)

**新手 3 步安装：**
1. 点击上方蓝色链接进入最新 Release 页面（或在 GitHub 仓库右侧栏点击 **Releases**）。
2. 拉到页面底部展开 **Assets**，点击下载 **`VoidStat_x.x.x_x64-setup.exe`**（仅约 2.3 MB，无需安装任何开发环境）。
3. 双击 `.exe` 完成安装。如 Windows SmartScreen 弹出「Windows 已保护你的电脑」提示，点击 **「更多信息」→「仍要运行」** 即可（个人开源项目未购买商业代码签名证书属正常现象）。

> 📖 **新手必看**：安装完成后，查看图文并茂的 [**《VoidStat 新手使用指南》**](docs/USER_GUIDE.md)，3 分钟掌握磁盘清理、空间黑洞、无损内存瘦身与 `Alt+Shift+V` Mini HUD。

---

## 界面演示

### 磁盘透镜（全部磁盘套娃式嵌套矩形树图）
![VoidStat 磁盘透镜演示](docs/images/storage-lens.png)

### 内存指挥台（实时物理内存分布与进程树聚合）
![VoidStat 内存指挥台演示](docs/images/memory-core.png)

---

## 已实现核心功能

### 1. 磁盘透镜（Storage Lens）
- **全部磁盘全景视图**：通过 `sysinfo::Disks` 自动识别本机固定 SSD/HDD、移动硬盘与网络映射盘。
- **套娃式嵌套矩形树图 + 旭日图**：采用 Bruls–Huizing–van Wijk Squarified Treemap 布局算法，支持 5 级 OLED 逐层抬升表面、层级深度切换（`1层` / `2层` / `3层` / `4层` / `自动`）、面包屑下钻、悬停祖先链高亮与光标跟随 HUD Tooltip，以及 DOM 节点上限（`<= 600`）与最小矩形阈值（`24x18px`）防卡顿保护。
- **低感后台磁盘扫描引擎**：
  - 使用独立低并发 `rayon` 线程池（`min(4, max(2, cores / 2))`）并开启 Windows `THREAD_MODE_BACKGROUND_BEGIN` 最低 CPU/IO 优先级，逐盘顺序扫描，不抢占前台应用与游戏资源。
  - `jwalk` 显式关闭符号链接跟踪（`follow_links(false)`）并跳过 Windows 重解析点及 `$Recycle.Bin` / `System Volume Information`。
  - 流式 Top-40 边扫边裁剪聚合为 `其他小文件`（单卷树总节点上限 `<= 2000`），每 `250ms` 节流推送扫描进度。

### 2. 跨盘暂存清理舱 & 空间黑洞
- 支持从树图或目录排行直接拖拽色块至底部 **暂存清理舱（Purge Dock）**，或从「空间黑洞」透视各盘构建缓存、WSL 虚拟磁盘、冗余 AI 权重、游戏着色器缓存并一键暂存。
- 默认通过 `trash` crate 安全移入 **Windows 回收站**；Rust 侧强制拦截盘符根目录（`C:\` 等）、`..` 路径穿越及 `C:\Windows` 核心系统目录。

### 3. 内存指挥台 & 系统托盘 & Mini HUD
- **实时物理内存监控**：复用单一 `sysinfo::System` 实例与 Win32 `GetPerformanceInfo`，每 `2500ms` 采集活跃进程、系统内核、压缩内存、待机缓存与空闲内存，并按应用名聚合进程树（含子进程 PID 明细与 24 点趋势 Sparkline）；窗口隐藏或离开内存页签时自动暂停进程遍历。
- **无损内存瘦身（`trim_memory`）**：调用 Win32 `EmptyWorkingSet` / `SetProcessWorkingSetSize` 释放闲置工作集（不关闭任何应用），内置关键系统进程（`dwm.exe`、`explorer.exe`、`csrss.exe`、`audiodg.exe`、`System` 等）与当前前台激活窗口进程白名单。
- **极简几何线框系统托盘 & 全局快捷键**：右下角托盘支持左键呼出主窗口、右键一键释放内存或退出；全局快捷键 **`Alt+Shift+V`** 随时切换独立置顶无边框 `600x440` Mini HUD 浮窗。

---

## 环境要求

- **Node.js** `>= 20`（推荐 `v22` / `v24`）
- **Rust** `stable`（`rustc` + `cargo`）
- **Windows 编译工具链**：Visual Studio C++ Build Tools（MSVC）或 `WinLibs MinGW-w64`
- **WebView2 Runtime**（Windows 10/11 通常已内置）

---

## 本地开发与验证

```powershell
# 1. 安装前端依赖
npm install

# 2. 仅启动前端预览（浏览器 Mock 模式）
npm run dev

# 3. 启动完整 Tauri v2 桌面端（开发热重载）
npm run tauri dev

# 4. 前端类型检查与生产构建
npm run build

# 5. Rust 单元测试与编译检查
cd src-tauri
cargo test
cargo check
```

---

## 打包发布

### 本地打包 Windows NSIS 安装包

```powershell
npm run tauri build -- --bundles nsis
```

产物位于 `src-tauri/target/release/bundle/nsis/`。

### GitHub Actions 自动构建并公开发布 Release

仓库已配置 [`.github/workflows/release.yml`](.github/workflows/release.yml)，推送 `v*` 格式标签时将在 `windows-latest` 自动编译 Windows NSIS 安装包并直接公开发布到 [GitHub Releases](https://github.com/DongSheng831/VoidStat/releases)：

```powershell
git tag v0.1.0
git push origin v0.1.0
```
