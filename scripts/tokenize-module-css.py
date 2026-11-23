#!/usr/bin/env python3
"""Migrate literal colours/shadows/fonts in a module's CSS to Garciloga design tokens.

Usage: python3 scripts/tokenize-module-css.py <dir-or-file> [...]

Context-aware and conservative:
- only background(-color), color, border(-*-color), outline-color, fill/stroke are touched;
- neutral/brand-green literals map to --vivo-* / --g-* roles (light & dark aware);
- semantic hues (red, amber, blue, violet...) and gradients/charts are left alone;
- white text (#fff) is kept: it sits on brand-dark/primary surfaces in both themes;
- @media print blocks are skipped.
"""
import colorsys, re, sys, pathlib

HEX = re.compile(r'#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b')
DECL = re.compile(r'(?<![\w-])(?P<prop>(?:background(?:-color)?|color|border(?:-(?:top|right|bottom|left|block|inline)(?:-start|-end)?)?(?:-color)?|outline(?:-color)?|fill|stroke))\s*:\s*(?P<val>[^;{}]*)')


def rgb(h):
    h = h.lstrip('#')
    if len(h) == 3:
        h = ''.join(c * 2 for c in h)
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def classify(h):
    r, g, b = rgb(h)
    hh, l, s = colorsys.rgb_to_hls(r, g, b)
    hue = hh * 360
    neutral = s < 0.18 or (l > 0.9 and s < 0.6) or (l < 0.16 and s < 0.6)
    green = 120 <= hue <= 185 and s >= 0.18
    return l, neutral, green


def token(prop, h):
    l, neutral, green = classify(h)
    if not (neutral or green):
        return None  # semantic/chart colour: keep
    if prop == 'color':
        if l > 0.9:
            return None  # white text on dark/primary surfaces
        if neutral:
            return 'var(--vivo-text)' if l < 0.3 else 'var(--vivo-muted)'
        return 'var(--g-primary-text)' if l < 0.45 else None
    if prop.startswith('outline'):
        return 'var(--g-focus)' if green else None
    if h.lower() in ('#09634d', '#074f3d'):
        return None  # literal brand green fill/border is intentional (same in both themes)
    if prop.startswith('border') or prop == 'stroke':
        if neutral:
            return 'var(--g-border-strong)' if l < 0.62 else 'var(--g-border)'
        return 'var(--vivo-primary)' if l < 0.5 else 'color-mix(in srgb,var(--vivo-primary) 35%,transparent)'
    # backgrounds / fill
    if neutral:
        if l >= 0.985:
            return 'var(--vivo-surface)'
        if l >= 0.94:
            return 'var(--g-surface-2)'
        if l >= 0.86:
            return 'var(--g-surface-3)'
        if l < 0.2:
            return 'var(--vivo-sidebar)'
        return None
    if l > 0.82:
        return 'var(--vivo-soft)'
    if l < 0.2:
        return 'var(--vivo-sidebar)'
    if l < 0.32:
        return 'var(--vivo-hover)'
    return 'var(--vivo-primary)'


SHADOW = re.compile(r'box-shadow\s*:\s*(?P<v>[^;{}]*)')


def shadow(v):
    if 'var(' in v or 'inset' in v or v.strip() in ('none', 'unset', 'inherit'):
        return None
    m = re.search(r'(-?\d+)px\s+(-?\d+)px\s+(\d+)px', v)
    if not m:
        return None
    blur = int(m.group(3))
    if v.count(',') - v.count('rgba(') * 3 - v.count('rgb(') * 2 > 1:
        pass
    return 'var(--g-shadow-1)' if blur <= 6 else 'var(--g-shadow-2)' if blur <= 28 else 'var(--g-shadow-3)'


FONT = re.compile(r'font-family\s*:\s*(?P<v>[^;{}]*)')


def font(v):
    if 'var(' in v or 'mono' in v.lower():
        return None
    return 'var(--fuente-cuerpo)'


def strip_print(css):
    out, i = [], 0
    for m in re.finditer(r'@media\s+print\s*\{', css):
        if m.start() < i:
            continue
        out.append(('keep', css[i:m.start()]))
        depth, j = 1, m.end()
        while j < len(css) and depth:
            depth += {'{': 1, '}': -1}.get(css[j], 0)
            j += 1
        out.append(('skip', css[m.start():j]))
        i = j
    out.append(('keep', css[i:]))
    return out


STABLE_BG = {'var(--vivo-sidebar)', 'var(--vivo-hover)', 'var(--vivo-primary)'}  # dark in both themes


def masked(val):
    return re.sub(r'var\([^()]*\)', lambda v: v.group(0).replace('#', '\x00'), val)


def map_val(prop, val, allow=None):
    """Return (new_value, changed_count). allow: optional predicate on token."""
    if 'gradient' in val or 'url(' in val or 'color-mix' in val:
        return val, 0
    n = 0

    def sub(hm):
        nonlocal n
        t = token(prop, hm.group(0))
        if t and (allow is None or allow(t)):
            n += 1
            return t
        return hm.group(0)
    return HEX.sub(sub, masked(val)).replace('\x00', '#'), n


def rule_body(body):
    decls = list(DECL.finditer(body))
    kind = lambda p: 'background' if p.startswith('background') else p
    bg = [d for d in decls if kind(d.group('prop')) == 'background']
    col = [d for d in decls if d.group('prop') == 'color']
    bg_fixed = re.search(r'background(?:-image)?\s*:[^;{}]*(gradient|url\()', body) or \
        re.search(r'background(?:-color)?\s*:[^;{}]*\brgba?\(', body)
    # decide text colour fate
    col_kept_dark = col_kept_light = False
    for d in col:
        v = masked(d.group('val'))
        for hm in HEX.finditer(v):
            if token('color', hm.group(0)) is None or bg_fixed:
                l = classify(hm.group(0))[0]
                col_kept_light |= l > 0.6
                col_kept_dark |= l <= 0.6
    plan = {}
    for d in bg:
        allow = None
        if col_kept_dark or col_kept_light:
            allow = lambda t: t in STABLE_BG and not col_kept_dark
        plan[d.start()] = map_val('background', d.group('val'), allow)
    bg_left_literal = any(HEX.search(masked(plan[d.start()][0])) for d in bg) or bg_fixed
    for d in decls:
        if d.start() in plan:
            continue
        p = d.group('prop')
        if p == 'color':
            plan[d.start()] = (d.group('val'), 0) if bg_left_literal else map_val('color', d.group('val'))
        else:
            plan[d.start()] = map_val(kind(p), d.group('val'))
    out, last, n = [], 0, 0
    for d in decls:
        v, c = plan[d.start()]
        n += c
        out.append(body[last:d.start('val')]); out.append(v); last = d.end('val')
    out.append(body[last:])
    return ''.join(out), n


def migrate(css):
    n = 0
    parts = []
    for kind_, chunk in strip_print(css):
        if kind_ == 'skip':
            parts.append(chunk)
            continue

        def rule(rm):
            nonlocal n
            body, c = rule_body(rm.group(1))
            n += c
            return '{' + body + '}'
        chunk = re.sub(r'\{([^{}]*)\}', rule, chunk)

        def sh(m):
            nonlocal n
            t = shadow(m.group('v'))
            if t and ('rgba' in m.group('v') or '#' in m.group('v')):
                n += 1
                return 'box-shadow:' + t + (' !important' if '!important' in m.group('v') else '')
            return m.group(0)
        chunk = SHADOW.sub(sh, chunk)

        def ff(m):
            nonlocal n
            t = font(m.group('v'))
            if t:
                n += 1
                return 'font-family:' + t + (' !important' if '!important' in m.group('v') else '')
            return m.group(0)
        chunk = FONT.sub(ff, chunk)
        parts.append(chunk)
    return ''.join(parts), n


def main(paths):
    total = 0
    for p in paths:
        p = pathlib.Path(p)
        files = [p] if p.is_file() else sorted(p.rglob('*.css'))
        for f in files:
            src = f.read_text()
            if re.search(r'--(surface|bg|text|accent)\s*:', src) and re.search(r'\.dark\b|data-theme|prefers-color-scheme', src):
                continue  # module owns its own light/dark theme
            out, n = migrate(src)
            if n:
                f.write_text(out)
                total += n
                print(f'{n:4d}  {f}')
    print('total', total)


if __name__ == '__main__':
    main(sys.argv[1:])
