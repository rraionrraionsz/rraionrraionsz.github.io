"""Create navigation and category pages from published Markdown only."""

from mkdocs.structure.files import File
from mkdocs.utils.meta import get_data
from mkdocs.exceptions import PluginError

import hashlib
from pathlib import Path
import posixpath

SECTIONS = {'知识库':'notes','项目':'projects','博客':'blog','AIx商业':'ai-business','资源收藏':'resources','关于我':'about'}

# Optional front matter "description" takes precedence over these archive excerpts.
EXCERPTS = {
'你好，世界！我的第一篇测试文章':'用一行 Python 代码，让终端向你打个招呼。',
'关于 Rraion':'从嵌入式开发到电路板与外壳设计，了解我的技能和开源经历。',
'致谢与交流':'感谢支持独立开发的朋友，也欢迎分享想法和技术问题。',
'产品里程碑':'通过交互式甘特图回顾玩具和小相机的研发进度。',
'Meme 玩具':'看看这款掌上玩具的尺寸、屏幕、电池和开源设计。',
'小照相机 v1.0':'观看实物演示，了解接口，并用自己的照片试试滤镜。',
'小照相机 v2.0':'查看第二代相机的外观细节和实机视频。',
'Grove 超声波传感器图纸':'查看切割效果，下载 DXF 图纸和 FreeCAD 工程。',
'ESP-IDF · Ubuntu 环境配置':'下载开发仓库，在 Ubuntu 上准备 ESP-IDF 工具链。',
'ESP-IDF · 基础知识':'认识 ESP-IDF 的工程结构与常用开发命令。',
'ESP-IDF · 第一个工程':'从创建项目开始，走一遍编译、烧录与调试流程。',
'ESP-IDF · 同步、互斥和队列':'了解不同任务如何协调执行并传递数据。',
'ESP-IDF · 信号量':'简记二值信号量与互斥锁两种同步机制。',
'ESP-IDF · GPIO':'通过 LED 闪烁示例，看 GPIO 输出和任务创建的写法。',
'用 FreeCAD 绘制 DXF':'从草图到图纸，记录制作 DXF 文件的过程。',
'树莓派 4 与 OpenWrt':'从烧录系统到设置网络，记录树莓派软路由的配置过程。',
'U8g2 MUI 菜单生成器':'编辑 JSON 配置，预览 OLED 菜单并生成 C 代码。',
'U8g2 · 基础知识':'了解如何驱动小尺寸显示屏，开始绘制界面。',
'U8g2 · 图形 API':'查阅绘制图形时常用的函数、参数和示例。',
'MUI · 控件入门':'认识菜单控件的组织方式和初始化代码。',
'MUI · 设计列表':'用 ESP32S3 与 SSD1306 做一个包含五个选项的列表。',
'MUI · 二级列表配置':'准备 OLED 和按键，为菜单跳转和返回配置硬件。',
'XIAO 网络相机构想':'探索通过 Wi-Fi 将相机照片传输到服务器的方案。',
'XIAO 最小 PlatformIO 工程':'下载基础工程，快速准备 XIAO ESP32S3 开发环境。',
'用 Zdog 设计书架':'在浏览器中查看三维书架，试着拖动模型改变视角。',
'触摸屏布局':'为触摸芯片和排线预留空间，避免按键影响连接。',
'相机进化史':'对比两代小相机的堆叠方式、屏幕与机身尺寸。',
'1.47 寸触摸屏资料':'查看 16 针触摸屏的建模预览与可下载图纸。'
}

def on_files(files, config, **kwargs):
    # Reassemble the film outside docs so only one playable file is published.
    parts = Path(config.config_file_path).parent / 'media' / 'code-to-capture'
    film = b''.join((parts / f'{i:02}.part').read_bytes() for i in range(10))
    if hashlib.sha256(film).hexdigest() != '0ca4b8e301a5e0f4f00a4d7f3d12a4fd39614700ad51817a920099fc1c64a9bd':
        raise PluginError('Code to Capture video checksum mismatch')
    files.append(File.generated(config, 'blog/code-to-capture/film.mp4', content=film))
    orbit_dir = Path(config.config_file_path).parent / 'media' / 'orbit'
    orbit = b''.join((orbit_dir / f'{i:02}.part').read_bytes() for i in range(9))
    if hashlib.sha256(orbit).hexdigest() != '4a1b94d2d826e7f0dcff8e0bd70f4f38604370920f3bd5bd3a0f03300e5eca12':
        raise PluginError('Orbit video checksum mismatch')
    files.append(File.generated(config, 'blog/orbit/film.mp4', content=orbit))
    nav = [{'首页':'index.md'}]
    posts = {s:[] for s in SECTIONS}
    collections = {}
    for f in files.documentation_pages():
        if f.src_uri == 'index.md':
            continue
        body, meta = get_data(f.content_string)
        section = meta.get('section')
        if meta.get('draft') or section not in posts or not body.strip():
            raise PluginError('Only reviewed pages with a section may be built: '+f.src_uri)
        cover = meta.get('cover', 'covers/alpine.webp')
        if not files.get_file_from_path(cover):
            raise PluginError(f'Missing cover for {f.src_uri}: {cover}')
        entry = dict(
            cover=cover,
            summary=meta.get('description') or EXCERPTS.get(meta['title'], '查看'+section+'文章详情。'),
            title=meta['title'],
            url='/'+f.url,
            path=f.src_uri,
            date=str(meta.get('updated','')),
            section=section,
            order=meta.get('order',99),
            collection_id=meta.get('collection_id'),
            in_collection=meta.get('in_collection'),
            stage=meta.get('stage', ''),
        )
        if entry['in_collection']:
            collections.setdefault(entry['in_collection'], []).append(entry)
        else:
            posts[section].append(entry)
    for cid, items in collections.items():
        collections[cid] = sorted(items, key=lambda p:(p['order'], p['title']))
    collection_meta = {}
    for label in posts:
        for row in posts[label]:
            if row['collection_id']:
                row['count'] = len(collections.get(row['collection_id'], []))
                collection_meta[row['collection_id']] = row
    menu = {'首页':'/'}
    for label, slug in SECTIONS.items():
        items = sorted(posts[label],key=lambda p:(p['order'],p['title']))
        posts[label] = items
        if not items and label != 'AIx商业':
            continue
        menu[label] = '/'+slug+'/'
        name = slug+'/index.md'
        lines = ['---','category: true','---','# '+label,'']
        if label == 'AIx商业':
            lines.append('探索 AI 在商业中的应用，从客户服务、市场营销到运营决策。')
        links = [name]
        for row in items:
            lines.append('- ['+row['title']+']('+posixpath.relpath(row['path'],slug)+')')
            if row['collection_id'] and collections.get(row['collection_id']):
                sub = [row['path']] + [{child['title']:child['path']} for child in collections[row['collection_id']]]
                links.append({row['title']:sub})
            else:
                links.append({row['title']:row['path']})
        files.append(File.generated(config,name,content='\n'.join(lines)+'\n'))
        nav.append({label:links})
    config.nav=nav
    config.extra['menu']=menu
    config.extra['cards']=posts
    config.extra['collections']=collections
    config.extra['collection_meta']=collection_meta
    all_posts = sum(posts.values(),[])
    config.extra['news']=sorted([p for p in all_posts if p.get('date')],key=lambda p:(p['date'], -p['order']), reverse=True)[:5]
    config.extra['projects']=posts['项目']
