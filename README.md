<p align="center">
  <img src=".github/assets/banner.png" alt="Cookie 转换器" width="100%">
</p>

<p align="center">
  <a href="https://fake-lie.github.io/cookie-converter/"><img alt="Try it online" src="https://img.shields.io/badge/Try%20it-Online-0F766E?style=for-the-badge"></a>
  <a href="https://github.com/FAKE-LIE/cookie-converter/releases/latest"><img alt="Download Android APK" src="https://img.shields.io/badge/Download-Android%20APK-3DDC84?style=for-the-badge&logo=android&logoColor=white"></a>
</p>

<p align="center">
  <a href="https://github.com/FAKE-LIE/cookie-converter/actions/workflows/ci.yml"><img src="https://github.com/FAKE-LIE/cookie-converter/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/FAKE-LIE/cookie-converter/actions/workflows/android.yml"><img src="https://github.com/FAKE-LIE/cookie-converter/actions/workflows/android.yml/badge.svg" alt="Android build"></a>
  <img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="MIT License">
  <img src="https://img.shields.io/badge/Privacy-100%25%20local-0F766E.svg" alt="100% local">
</p>

在浏览器和 Android 上转换 Cookie 格式：**Cookie 请求头** ↔ **浏览器 JSON** ↔ **Netscape cookies.txt**。所有转换都在本地完成，Cookie 不会离开你的设备。

## 特性

- **三种格式双向互转** —— Cookie 请求头、浏览器导出的 JSON、Netscape `cookies.txt`
- **自动识别输入** —— 粘贴即可转换；兼容 Cookie-Editor、EditThisCookie 和 `{ "cookies": [...] }`
- **属性完整** —— domain、path、过期时间、httpOnly、secure、sameSite、`#HttpOnly_`
- **100% 本地处理** —— 没有后端、没有统计、没有第三方请求
- **离线可用** —— PWA 可添加到主屏幕；Android APK 不申请联网权限
- **零依赖** —— 原生 JavaScript，构建不需要安装 npm 包

## 界面预览

<p align="center">
  <img src=".github/assets/screenshot.png" alt="Cookie 转换器界面：浏览器 JSON 转 Cookie 请求头" width="100%">
</p>

<p align="center"><sub>在线版默认是空白的；想直接看效果可以打开 <a href="https://fake-lie.github.io/cookie-converter/?demo=1">示例模式</a>。</sub></p>

## 快速开始

### 网页版

打开 [fake-lie.github.io/cookie-converter](https://fake-lie.github.io/cookie-converter/)。

- 手机浏览器可“添加到主屏幕”，像 App 一样离线使用
- 转换、复制、下载都在本地完成

### Android APK

到 [Releases](https://github.com/FAKE-LIE/cookie-converter/releases/latest) 下载 APK 并安装。

- Android 10 及以上
- 不申请 `INTERNET` 权限，完整离线
- 复制使用系统剪贴板，下载保存到 **下载/CookieConverter/**
- 外部链接交给系统浏览器打开

### 离线单文件

Releases 里的 `cookie-converter.html` 已内联全部 CSS 和 JS，下载后双击即可离线使用。

## 支持的格式

| 格式 | 示例 | 常见场景 |
| --- | --- | --- |
| Cookie 请求头 | `sid=abc; theme=dark` | 请求调试、脚本、API |
| 浏览器 JSON | Cookie-Editor / EditThisCookie 导出 | 浏览器扩展之间迁移 |
| Netscape cookies.txt | curl、wget、yt-dlp | 命令行下载器 |

### Cookie 请求头

```text
sid=abc123; theme=dark; prefs=lang%3Dzh
```

请求头不携带域名、路径和过期时间。把它导出为 JSON 或 `cookies.txt` 时，请在页面里填写“默认域名”。

### 浏览器 JSON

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

导出的 JSON 兼容 Cookie-Editor 的字段：`expirationDate`、`session`、`hostOnly`、`sameSite`、`storeId` 等。

### Netscape cookies.txt

```text
# Netscape HTTP Cookie File
.example.com	TRUE	/	TRUE	1893456000	session_id	abc123
#HttpOnly_.example.com	TRUE	/	TRUE	0	secret	xyz
```

## 转换细节

- Cookie 的 `name` / `value` 按原样保留，**不做 URL 解码**
- 会话 Cookie 导出为 JSON 时 `session: true`、`expirationDate: null`；导出为 `cookies.txt` 时过期时间为 `0`
- 默认保留 `#HttpOnly_` 前缀（可在页面里关闭）
- 工具不校验 Cookie 是否有效，也不会联网验证

## 隐私

这个工具不会上传你的 Cookie：

- 页面没有后端、分析脚本、字体 CDN 或其他第三方请求
- Cookie 内容不写入 `localStorage`；只保存主题偏好（`light` / `dark`）
- 下载文件由浏览器本地生成
- Android App 没有 `INTERNET` 权限

## 本地开发

需要 Node.js 18+。项目本身零依赖，不需要 `npm install`。

```bash
git clone https://github.com/FAKE-LIE/cookie-converter.git
cd cookie-converter

npm test        # 运行转换逻辑单元测试
npm run build   # 重新生成 docs/（内联 CSS / JS 的发布版）
npm run preview # 用 Python 静态服务器预览 docs/
```

项目结构：

```text
src/                网页版源码（转换逻辑 + 界面）
test/               单元测试
docs/               构建产物，GitHub Pages 从这里发布
android/            Android WebView 封装（Gradle 项目）
.github/assets/     README 横幅和截图
```

推送到 `main` 后，GitHub Actions 会自动：

- 运行测试
- 构建 `docs/` 并检查它是否和源码一致
- 编译 Android debug APK 和未签名 release APK

### Android 本地构建

需要 Android SDK（`platforms;android-34`、`build-tools;34.0.0`）和 JDK 17。

```bash
npm run build
cd android
./gradlew assembleDebug
```

## 贡献

欢迎提交 issue、PR 或新的格式支持。改动后请先运行：

```bash
npm test && npm run build
```

## 许可证

[MIT](LICENSE)

<p align="center"><sub>如果这个工具对你有用，欢迎给个 Star ⭐</sub></p>

---

## English

A local-only cookie format converter for the web and Android.

Convert between **Cookie request headers**, **browser JSON exports** (Cookie-Editor / EditThisCookie compatible), and **Netscape `cookies.txt`** files used by curl, wget, yt-dlp, and more.

- [Try it online](https://fake-lie.github.io/cookie-converter/) · [Demo with example data](https://fake-lie.github.io/cookie-converter/?demo=1)
- [Download the Android APK](https://github.com/FAKE-LIE/cookie-converter/releases/latest)
- Everything runs client-side; the Android app requests no `INTERNET` permission
- PWA-ready, offline-capable, dependency-free
- MIT licensed
