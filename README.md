# Cookie 转换器

一个**完全在浏览器里运行**的 Cookie 格式转换工具：在 Cookie 请求头、浏览器导出的 JSON 和 Netscape `cookies.txt` 之间互相转换。没有后端，没有追踪，Cookie 不会离开你的设备。

[![CI](https://github.com/FAKE-LIE/cookie-converter/actions/workflows/ci.yml/badge.svg)](https://github.com/FAKE-LIE/cookie-converter/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**在线使用：** <https://FAKE-LIE.github.io/cookie-converter/>

> 手机上打开后，可以在浏览器菜单里选择“添加到主屏幕”，像 App 一样使用，离线也能打开。
>
> 也提供 Android APK（WebView 封装，离线可用），见 [Releases](https://github.com/FAKE-LIE/cookie-converter/releases)。

## 功能

- **三种格式互转**
  - Cookie 请求头：`sid=abc; theme=dark`
  - 浏览器 JSON（兼容 Cookie-Editor / EditThisCookie 导出格式）
  - Netscape `cookies.txt`（curl、wget、yt-dlp 等使用）
- 自动识别输入格式
- 保留 `domain`、`path`、`expires` / `expirationDate`、`httpOnly`、`secure`、`sameSite` 等属性
- 输出 Netscape 文件时支持 `#HttpOnly_` 前缀
- 自动转换、一键复制、下载文件
- 响应式界面，支持浅色 / 深色主题
- **可以添加到主屏幕（PWA）**，离线可用
- **Android APK**（WebView 封装，离线可用）
- 零依赖，不需要构建工具也能运行

## 支持的格式

### Cookie 请求头

```text
sid=abc123; theme=dark; prefs=lang%3Dzh
```

请求头不携带域名、路径、过期时间等属性；如果要把它们导出为 JSON 或 `cookies.txt`，请在页面里填写“默认域名”。

### 浏览器 JSON

支持 Cookie-Editor、EditThisCookie 以及常见的 `{ "cookies": [...] }` 包装：

```json
[
  {
    "domain": ".example.com",
    "expirationDate": 1893456000,
    "hostOnly": false,
    "httpOnly": true,
    "name": "session_id",
    "path": "/",
    "sameSite": "lax",
    "secure": true,
    "session": false,
    "storeId": null,
    "value": "abc123"
  }
]
```

导出的 JSON 使用 Cookie-Editor 兼容字段（`expirationDate`、`session`、`hostOnly`、`sameSite` 等）。

### Netscape `cookies.txt`

```text
# Netscape HTTP Cookie File
.example.com	TRUE	/	TRUE	1893456000	session_id	abc123
#HttpOnly_.example.com	TRUE	/	TRUE	0	secret	xyz
```

## 隐私

- 页面没有任何后端接口，也不会把输入发送到任何地方。
- 没有分析脚本、字体 CDN 或第三方请求。
- 只在 `localStorage` 里保存主题偏好（`light` / `dark`），不会保存 Cookie 内容。
- 下载的文件在本地生成。

## 本地开发

需要 Node.js 18+（测试使用 Node 内置的 `node:test`，不需要安装依赖）。

```bash
npm test        # 运行单元测试
npm run build   # 生成单文件版到 docs/
npm run preview # 用 Python 本地预览 docs/，默认端口 4173
```

项目结构：

```text
src/
  index.html     页面
  app.js         转换逻辑 + 界面逻辑
  styles.css     样式
  manifest.webmanifest / sw.js / icons/   PWA
scripts/
  build.mjs      把 CSS / JS 内联进 docs/index.html
test/
  convert.test.mjs
docs/            构建产物（GitHub Pages 直接发布）
```

`npm run build` 会重新生成 `docs/`。修改源码后记得提交更新后的 `docs/`。

## Android App

`android/` 是同一套页面的 Android WebView 封装：

- **不需要 INTERNET 权限**，页面和图标都从 APK 内的 assets 加载
- 最低 Android 10（API 29），目标 API 34
- 页面里的「复制」使用系统剪贴板
- 页面里的「下载」会保存到 **下载/CookieConverter/**
- 页面里的 GitHub 等外部链接交给系统浏览器打开

构建前先生成网页产物：

```bash
npm run build
cd android
./gradlew assembleDebug     # 生成 app/build/outputs/apk/debug/app-debug.apk
./gradlew assembleRelease   # 生成未签名的 release APK
```

Android SDK 需要 `platforms;android-34` 和 `build-tools;34.0.0`。`android/app/build.gradle` 会在构建时把 `docs/` 复制进 APK 的 assets，所以改网页后要先 `npm run build`。

## 编译 / 发布

- GitHub Pages 直接从 `main` 分支的 `docs/` 目录发布。
- 每次推送到 `main` 后，GitHub Actions 会运行测试并检查 `docs/` 是否已经是最新构建。
- Releases 里会附带单文件版 `cookie-converter.html`，下载后双击即可离线使用。

## 许可证

[MIT](LICENSE)

欢迎 issue 和 PR。

---

## English

A dependency-free, client-side cookie converter. Convert between:

- `Cookie` request-header strings
- Browser JSON exports (Cookie-Editor / EditThisCookie compatible)
- Netscape `cookies.txt` files used by curl, wget, yt-dlp, etc.

Everything runs locally in the browser; nothing is uploaded.

```bash
npm test
npm run build   # outputs the deployable site to docs/
```

The GitHub Pages site is served from `docs/`. The app is installable as a PWA and works offline.
An Android WebView wrapper is in `android/` (no INTERNET permission, offline assets, native clipboard/download bridges).

MIT licensed.
