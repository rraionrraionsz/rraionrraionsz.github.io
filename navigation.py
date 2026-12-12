"""Create navigation and category pages from published Markdown only."""

from mkdocs.structure.files import File
from mkdocs.utils.meta import get_data
from mkdocs.exceptions import PluginError

import posixpath

SECTIONS = {'知识库':'notes','项目':'projects','博客':'blog','AI 实践':'ai','资源收藏':'resources','关于我':'about'}

def on_files(files, config, **kwargs):
    nav = [{'首页':'index.md'}]
    posts = {s:[] for s in SECTIONS}
    for f in files.documentation_pages():
        if f.src_uri == 'index.md':
            continue
        body, meta = get_data(f.content_string)
        section = meta.get('section')
        if meta.get('draft') or section not in posts or not body.strip():
            raise PluginError('Only reviewed pages with a section may be built: '+f.src_uri)
        posts[section].append(dict(title=meta['title'], url='/'+f.url, path=f.src_uri,
                                   date=str(meta.get('updated','')), section=section, order=meta.get('order',99)))
    menu = {'首页':'/'}
    for label, slug in SECTIONS.items():
        items = sorted(posts[label],key=lambda p:(p['order'],p['title']))
        if not items:
            continue
        menu[label] = '/'+slug+'/'
        name = slug+'/index.md'
        lines = ['---','category: true','---','# '+label,'']
        links = [name]
        for row in items:
            lines.append('- ['+row['title']+']('+posixpath.relpath(row['path'],slug)+')')
            links.append({row['title']:row['path']})
        files.append(File.generated(config,name,content='\n'.join(lines)+'\n'))
        nav.append({label:links})
    config.nav=nav
    config.extra['menu']=menu
    all_posts = sum(posts.values(),[])
    config.extra['news']=sorted([p for p in all_posts if p['date']],key=lambda p:p['date'], reverse=True)[:5]
    config.extra['projects']=posts['项目']

