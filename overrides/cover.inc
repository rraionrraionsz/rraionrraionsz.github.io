{% set k=i%3 %}{% set uid='cr'~i %}
<svg viewBox="0 0 400 164" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" fill="none">
<defs>
<linearGradient id="{{uid}}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="white"/><stop offset=".38" stop-color="var(--pale)"/><stop offset="1" stop-color="var(--tone)"/></linearGradient>
<pattern id="grid{{i}}" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".9" fill="var(--tone)" opacity=".27"/></pattern>
</defs>
<path fill="url(#grid{{i}})" d="M0 0H400V164H0z"/>
<g stroke="var(--tone)" stroke-width="1.3" stroke-linejoin="round">
{% for x in [0,400] %}<g transform="translate({{x}} 0) scale({{1 if x==0 else -1}} 1)" opacity=".5">
<path d="M0 93H84L110 67H158 M0 47H61L80 66H95 M0 117H100L122 95H150 M32 135H106L133 108H165"/>
{% for cx,cy in [(32,135),(95,66),(61,47),(84,93),(100,117)] %}<circle cx="{{cx}}" cy="{{cy}}" r="3" fill="white"/>{% endfor %}</g>{% endfor %}
{% if k==0 %}
{% for y in [106,81,56] %}<g transform="translate(200 {{y}})">
<path d="M-69 0V10L0 44L69 10V0" fill="var(--tone)"/><path d="M-69 0L0 -34L69 0L0 34Z" fill="url(#{{uid}})"/><path stroke="white" d="M-50 0L0 -24L50 0L0 24Z" />
<path stroke="white" stroke-width="3" d="M38 24l6 -3m5 -2l6 -3"/></g>{% endfor %}
{% elif k==1 %}
<circle cx="200" cy="82" r="66" stroke-dasharray="2 5"/><circle cx="200" cy="82" r="54" fill="url(#{{uid}})"/><circle cx="200" cy="82" r="41" fill="var(--tone)" stroke="white"/>
{% for h in [5,14,24,12,19,8,4] %}<path d="M{{176+loop.index0*8}} {{82-h}}v{{h*2}}" stroke="white" stroke-width="4" stroke-linecap="round"/>{% endfor %}
{% else %}
<g transform="translate(200 82) rotate(-12)">
{% for a in [0,90,180,270] %}<g transform="rotate({{a}})">{% for x in range(-36,37,12) %}<path d="M{{x}} -65v22" stroke-width="4"/>{% endfor %}</g>{% endfor %}
<rect x="-50" y="-50" width="100" height="100" rx="13" fill="url(#{{uid}})"/><rect x="-36" y="-36" width="72" height="72" rx="9" fill="var(--tone)" stroke="white"/>
<path d="M-20 -9v-11h11M9 -20h11v11M20 9v11H9M-9 20h-11V9" stroke="white" stroke-width="3"/><circle r="10" stroke="white" stroke-width="3"/></g>
{% endif %}</g></svg>
