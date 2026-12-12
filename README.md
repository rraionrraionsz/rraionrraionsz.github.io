# Rraion 的笔记

[访问网站](https://rraionrraionsz.github.io/) · [部署记录](https://github.com/rraionrraionsz/rraionrraionsz.github.io/actions)

用 Python 3.13 安装 `pip install mkdocs-material==9.7.7 "mkdocs<2"`，在仓库根目录运行 `mkdocs serve` 预览。提交前执行 `mkdocs build --strict`。推送到 main 后，GitHub Actions 会发布到 Pages。

## 发布文章

这是公开仓库。仅提交已获准公开的正文和附件，草稿请放在私有位置。将 Markdown 文件放入 docs 下，用以下格式开头。

```yaml
---
title: 文章标题
section: 知识库
order: 10
updated: "2026-12-12"
---
```

section 可选知识库、项目、博客、AI 实践、AIx商业、资源收藏、关于我。order 越小，栏目内位置越靠前。updated 为最近更新的真实日期，可省略。navigation.py 自动生成栏目和首页数据，AIx商业常驻，其他空栏目隐藏。卡片摘要可用 description 指定。导入的旧笔记不虚构更新日期。

旧站资料来源为 [RraionWang 的公开网站](https://github.com/RraionWang/RraionWang.github.io/tree/e4889ffb614d2b20ca094e013fec69eb613495f9)。保留原技术文档路径、交互示例与附件。第三方软件沿用其原许可。

## 文章封面

每篇文章配一张与内容相关的横幅图，约 2.54:1。将 WebP 放进 docs/covers，在文章头部添加 `cover: covers/文件名.webp`。路径按 docs 目录解析。未指定时使用 alpine.webp，指定但找不到图片时停止构建。
