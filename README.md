# 发球战绩海报生成器

面向手机现场使用的纯静态网页，可生成个人发球战绩海报和活动排名总榜。

- 无需账号登录
- 照片只在当前浏览器本地处理
- 成绩保存在当前设备浏览器中
- 同一选手保留最高发球速度
- 支持单条纠错、生成活动总榜和活动结束后一键清空

## 上传到 GitHub

1. 在 GitHub 新建一个空仓库，不要勾选自动创建 README。
2. 解压上传包，将解压后的全部文件上传到仓库根目录。
3. 打开仓库的 `Settings → Pages`。
4. 在 `Build and deployment` 中将 Source 设为 `GitHub Actions`。
5. 打开仓库的 `Actions` 页面，等待 `Deploy GitHub Pages` 运行完成。
6. 部署完成后，Pages 页面会显示可访问的网址。

仓库必须包含 `.github/workflows/pages.yml`；如果网页上传界面未显示隐藏文件夹，请使用 GitHub Desktop 上传整个解压目录。

## 本地运行

需要 Node.js 22 或更高版本：

```bash
npm install
npm run dev:pages
```

构建 GitHub Pages 静态文件：

```bash
npm run build:pages
```

生成结果位于 `docs/`。

## 现场数据说明

成绩榜只存储在当前手机的当前浏览器中，不会上传到服务器。更换手机、使用无痕模式或清除浏览器数据后，历史成绩无法恢复。

活动结束时请先生成并保存活动总榜 PNG，确认图片下载成功后，再点击“活动结束，清空全部数据”。
