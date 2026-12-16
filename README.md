# FourierLab · 圆上圆

**傅里叶绘图仪**把一条轮廓拆成旋转的向量。把这些向量首尾相接，最后一个箭头的尖端就能画出原来的轮廓。

[在线体验](https://xingya23333.github.io/FourierLab/)　·　[下载 Windows x64 版](https://github.com/Xingya23333/FourierLab/releases)　·　[使用说明与数学推导](docs/guide.md)

[![凤尾蝶演示，64 个旋转圆与一个固定基点叠加，金色轨迹逐渐勾勒出蝶翼](docs/preview.png)](https://xingya23333.github.io/FourierLab/)

## 试一试，画出一只凤尾蝶

1. 在画布左上角选 **凤尾蝶**，点击 **末端描线**。
2. 依次切换 **5 项、21 项、101 项**，观察翅膀边缘的尖角，再对比右侧的均方根误差。
3. 在左侧选一个频率，回到 **求系数**，看这个圆的半径和初相位是怎么算出来的。点 **拼接圆**，查看它接在了哪里。

也可以拖入自己的 SVG。轮廓解析和傅里叶计算都在本机完成。支持导出系数和采样数据（CSV）、展开式（TXT）、重建曲线（SVG）、画布（PNG）及描线动画（MP4 或 WebM）。

## 一个圆对应哪一项？

沿闭合轮廓等弧长采样，把第 $j$ 个点写成复数 $z_j$，再用离散傅里叶变换计算系数。选取频率集合 $S$ 后，时刻 $t$ 的笔尖位置为

$$
c_k=\frac{1}{N}\sum_{j=0}^{N-1}z_j e^{-2\pi i k j/N},
\qquad
\widehat z(t)=\sum_{k\in S} c_k e^{2\pi i k t}.
$$

$c_0$ 是固定基点。其余每一项的半径是 $|c_k|$，初相位是 $\arg c_k$。一个周期内，正频率逆时针旋转，负频率顺时针旋转。上图选取了从 $-32$ 到 $32$ 的 65 项，因此有一个基点和 64 个旋转圆。

## 离线运行

- **Windows x64**　从 [Releases](https://github.com/Xingya23333/FourierLab/releases) 下载文件名以 `win-x64.zip` 结尾的压缩包，解压后打开 `傅里叶绘图仪.exe`。桌面版使用 .NET Framework 和 Microsoft Edge WebView2 运行时。
- **浏览器**　下载仓库并解压，用新版 Edge 或 Chrome 打开根目录的 `index.html`。该文件已包含页面所需的脚本、样式和内置轮廓。

## 源码与验证

| 文件 | 功能 |
| --- | --- |
| [src/contours.js](src/contours.js) | 解析 SVG、等弧长采样 |
| [src/fourier.js](src/fourier.js) | 快速傅里叶变换、选取系数和重建 |
| [src/projection.js](src/projection.js) · [src/lesson.js](src/lesson.js) | 演示单项系数的求解和圆的拼接 |
| [src/render.js](src/render.js) · [src/record.js](src/record.js) | 绘制向量链和录制动画 |
| [desktop/](desktop/) | Windows 桌面程序和 [WebView2 声明](desktop/WebView2-NOTICES.txt) |

在仓库根目录使用 Node.js 22 或 24 运行以下命令。修改 `src/` 后重新构建，将生成的 `index.html` 一起提交即可更新在线演示。

~~~sh
node build.cjs
node --test tests/fourier.test.cjs tests/projection.test.cjs
~~~

浏览器测试需要 Playwright。Windows 默认使用已安装的 Edge，其他平台还需执行 `npx playwright install chromium`。

~~~sh
npm install --no-save --no-package-lock playwright
node tests/contours.test.cjs
node tests/app.test.cjs
node tests/lesson.test.cjs
node tests/record.test.cjs
~~~

在 64 位 Windows 上使用 PowerShell 7 运行 `./desktop/build.ps1` 可生成桌面版。构建需要 Node.js 和 .NET Framework 的 64 位 C# 编译器。脚本首次构建会下载并校验 WebView2 SDK。
