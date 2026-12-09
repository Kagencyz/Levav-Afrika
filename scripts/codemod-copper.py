#!/usr/bin/env python3
"""One-off codemod (PDR-0019 sitewide): dark/lime theme -> Copper & Malachite.

Rewrites class lists inside string literals with context: text on a solid
copper/malachite fill stays white; everywhere else white text becomes ink.
Run from the repository root: python3 scripts/codemod-copper.py
"""
import re
import sys
from pathlib import Path

SKIP = {
    'src/components/ui/shader-animation.tsx',  # WebGL demo, not product UI
    'src/pages/ShaderDemo.tsx',
    'src/copy/locales/en-ZM.ts',
}

HEX = [
    (r'#C6FF34', '#A8541F'),            # lime -> copper
    (r'#D4FF5C|#D4FF66|#B8F020|#B5E62E|#B8F030', '#8A4316'),  # lime hovers -> deep copper
    (r'#7E3BED', '#0E5A47'),            # violet -> malachite
    (r'#9B6BF2|#9D5CFF|#6B2BD9|#A070F0|#8F55F0', '#0B4A3A'),
    (r'#1A1A2E', '#FFFFFF'),
    (r'#A0A0A0|#666666|#888888|#999999', '#6B645A'),  # greys -> ink-muted
    (r'#0A0A0A|#111111|#141414|#1A1A1A', '#FFFFFF'),  # dark surfaces -> white cards
]
RGBA = [
    (r'rgba\(\s*198\s*,\s*255\s*,\s*52\s*,', 'rgba(168, 84, 31,'),
    (r'rgba\(\s*126\s*,\s*59\s*,\s*237\s*,', 'rgba(14, 90, 71,'),
    (r'rgba\(\s*255\s*,\s*255\s*,\s*255\s*,', 'rgba(20, 18, 15,'),
]

ACCENT_FILL = re.compile(
    r'^((?:[a-z-]+:)*)(?:bg-(?:\[#A8541F\]|\[#8A4316\]|\[#0E5A47\]|\[#0B4A3A\]|copper|copper-deep|malachite|lime|violet'
    r'|red-[5-9]00|green-[6-9]00|emerald-[6-9]00|blue-[6-9]00|ink)|from-\[#A8541F\]|from-\[#0E5A47\]|btn-lime|btn-copper)$'
)
LIGHT_TEXT_STATUS = re.compile(
    r'^((?:[a-z-]+:)*)text-(red|amber|yellow|orange|green|emerald|blue|sky|purple|pink|rose|teal|cyan|lime)-(100|200|300|400)(/\S+)?$'
)
ALPHA = re.compile(r'^\[?0?\.(\d+)\]?$|^(\d+)$')


def alpha_value(raw: str) -> float:
    raw = raw.strip('[]')
    try:
        value = float(raw)
    except ValueError:
        return 0.1
    return value / 100 if value > 1 else value


def convert_token(token: str, fills: set) -> str:
    prefix_match = re.match(r'^((?:[a-z0-9-]+:)*)(.*)$', token)
    prefix, core = prefix_match.group(1), prefix_match.group(2)
    # Text sits on an accent fill when the fill is unconditional, or applies
    # under the same state prefix (e.g. hover:bg-copper + hover:text-white).
    on_accent = '' in fills or (prefix != '' and prefix in fills)
    if prefix.endswith('placeholder:'):
        return prefix + 'text-ink/45' if core.startswith('text-white') else token

    status = LIGHT_TEXT_STATUS.match(token)
    if status and not on_accent:
        return f"{status.group(1)}text-{status.group(2)}-700{status.group(4) or ''}"

    if core == 'text-white' or core.startswith('text-white/'):
        return token if on_accent else prefix + core.replace('text-white', 'text-ink', 1)
    if core == 'text-black' or core.startswith('text-black/'):
        return prefix + core.replace('text-black', 'text-white' if on_accent else 'text-ink', 1)
    if core.startswith('bg-white/'):
        return prefix + core.replace('bg-white/', 'bg-ink/', 1)
    if core.startswith(('border-white/', 'divide-white/')):
        kind = core.split('-white/')[0]
        a = alpha_value(core.split('/', 1)[1])
        return prefix + (f'{kind}-rule' if a <= 0.12 else f'{kind}-ink/[{min(a, 0.3):g}]')
    if core in ('border-white', 'divide-white'):
        return prefix + core.replace('white', 'rule')
    if core.startswith('ring-white'):
        return prefix + core.replace('ring-white', 'ring-ink', 1)
    if core in ('bg-black', 'bg-midnight', 'bg-[#000000]', 'bg-[#000]'):
        return prefix + 'bg-paper'
    if core.startswith('bg-black/'):
        return prefix + core.replace('bg-black/', 'bg-ink/', 1)
    if core.startswith(('from-black', 'via-black', 'to-black')):
        return prefix + core.replace('black', 'paper', 1)
    if core in ('ring-offset-black', 'ring-offset-midnight'):
        return prefix + 'ring-offset-paper'
    if core in ('fill-white', 'stroke-white') and not on_accent:
        return prefix + core.replace('white', 'ink')
    for old, new in (('lime', 'copper'), ('violet', 'malachite')):
        for utility in ('text', 'bg', 'border', 'ring', 'from', 'to', 'via', 'fill', 'stroke', 'shadow', 'outline', 'decoration'):
            if core == f'{utility}-{old}' or core.startswith(f'{utility}-{old}/'):
                return prefix + core.replace(f'{utility}-{old}', f'{utility}-{new}', 1)
    if core in ('text-light-gray', 'text-medium-gray'):
        return prefix + 'text-ink-muted'
    return token


CLASSY = re.compile(r'(?:^|\s)(?:[a-z-]+:)*(?:text|bg|border|from|to|via|ring|divide|placeholder|fill|stroke)-')


def convert_class_string(value: str) -> str:
    if not CLASSY.search(value):
        return re.sub(r'\$\{[^}]*\}', lambda m: '${' + convert_strings(m.group(0)[2:-1]) + '}', value) if '${' in value else value
    # Keep ${...} interpolations intact; convert the static class text around them.
    parts = re.split(r'(\$\{[^}]*\})', value)
    tokens_all = ' '.join(p for p in parts if not p.startswith('${')).split()
    fills = {m.group(1) for t in tokens_all if (m := ACCENT_FILL.match(t))}
    out = []
    for part in parts:
        if part.startswith('${'):
            out.append('${' + convert_strings(part[2:-1]) + '}')
            continue
        out.append(re.sub(r'\S+', lambda m: convert_token(m.group(0), fills), part))
    return ''.join(out)


STRING = re.compile(r'"(?:[^"\\\n]|\\.)*"|\'(?:[^\'\\\n]|\\.)*\'|`(?:[^`\\]|\\.)*`', re.S)


def convert_strings(text: str) -> str:
    return STRING.sub(lambda m: m.group(0)[0] + convert_class_string(m.group(0)[1:-1]) + m.group(0)[-1], text)


def convert_source(text: str) -> str:
    for pattern, replacement in HEX:
        text = re.sub(pattern, replacement, text, flags=re.I)
    for pattern, replacement in RGBA:
        text = re.sub(pattern, replacement, text)
    return convert_strings(text)


def main() -> int:
    changed = 0
    for path in sorted(Path('src').rglob('*')):
        rel = path.as_posix()
        if path.suffix not in ('.tsx', '.ts') or rel in SKIP or rel.endswith('.test.ts'):
            continue
        before = path.read_text()
        after = convert_source(before)
        if after != before:
            path.write_text(after)
            changed += 1
    print(f'codemod-copper: rewrote {changed} files')
    return 0


if __name__ == '__main__' and '--contrast' not in sys.argv:
    sys.exit(main())


# ── Pass 2: contrast floor on paper (from the axe-core audit, 2026-12-09) ──
# Faded text that read on black fails on paper. Minimum ink opacity 65%
# (5.15:1 on tinted panels); copper text uses deep copper; status hexes that
# were tuned for dark backgrounds move to Tailwind 700 shades.
def _alpha_floor(match: re.Match, colour: str, floor: int = 65) -> str:
    raw = match.group(2).strip('[]')
    value = float(raw) * (100 if '.' in raw else 1)
    return f'{match.group(1)}text-{colour}/{floor}' if value < floor else match.group(0)


STATUS_TEXT = {
    'eab308': 'amber-700', 'f59e0b': 'amber-700', 'ffb800': 'amber-700',
    'ef4444': 'red-700', 'ff4d4d': 'red-700',
    '10b981': 'emerald-700', '00d084': 'emerald-700',
    '3b82f6': 'blue-700', 'ec4899': 'pink-700',
}


def contrast_pass(text: str) -> str:
    text = re.sub(r'#6B645A', '#5E584F', text, flags=re.I)
    for colour in ('ink', 'paper'):
        text = re.sub(
            r'(?<![\w/\[-])((?:[a-z-]+:)*)text-' + colour + r'/(\[0?\.\d+\]|\d{1,2})(?![\d\]])',
            lambda m, c=colour: _alpha_floor(m, c), text)
    text = re.sub(r'(?<![\w-])((?:[a-z-]+:)*)text-\[#A8541F\]', r'\1text-[#8A4316]', text, flags=re.I)
    text = re.sub(r'(?<![\w-])((?:[a-z-]+:)*)text-copper(?![\w-])', r'\1text-copper-deep', text)
    text = re.sub(
        r'(?<![\w-])((?:[a-z-]+:)*)text-\[#(' + '|'.join(STATUS_TEXT) + r')\]',
        lambda m: f"{m.group(1)}text-{STATUS_TEXT[m.group(2).lower()]}", text, flags=re.I)
    return text


def run_contrast_pass() -> None:
    changed = 0
    for path in sorted(Path('src').rglob('*')):
        rel = path.as_posix()
        if path.suffix not in ('.tsx', '.ts') or rel in SKIP or rel.endswith('.test.ts'):
            continue
        before = path.read_text()
        after = contrast_pass(before)
        if after != before:
            path.write_text(after)
            changed += 1
    print(f'codemod-copper contrast pass: rewrote {changed} files')


if __name__ == '__main__' and '--contrast' in sys.argv:
    run_contrast_pass()
