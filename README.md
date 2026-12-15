# ISNOTMOON

基于 **原生 HTML5 / CSS3 / JavaScript (ES Modules)** 结合 **Three.js** 程序化 3D 建模构建的个人空间与 AI 技术博客。

## 页面结构

- **[index.html](./index.html)**：无框全屏 3D 个人主页与简介名片，滚动自「陨石月核」演进至致敬个人头像意象的「冰蓝晶体玫瑰」。
- **[articles.html](./articles.html)**：独立 3D 环轨交互画廊，支持鼠标滚轮、拖拽、键盘 `←`/`→`、`Enter` 与点击 3D 棱镜切换并进入文章阅读。
- **[articles/*.html](./articles/)**：5 篇围绕 **AI 应用开发与工程实战** 的独立 HTML 文章页面，配备随阅读滚动与鼠标视差演进的全屏 Three.js 3D 伴生动效场景、章节目录追踪、滚动渐显排版动效与上下篇直达导航。

## 本地预览

```bash
python3 -m http.server 8080
```

浏览器访问 `http://localhost:8080`。
