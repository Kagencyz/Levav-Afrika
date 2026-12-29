"""Cuts Inter and Inter Tight (SIL Open Font License) to the weights Levav uses, 400 to 700.
Run from the repository root after changing the font packages: pip install fonttools brotli"""
import io, os
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

for family in ('inter', 'inter-tight'):
    font = TTFont(f'node_modules/@fontsource-variable/{family}/files/{family}-latin-wght-normal.woff2')
    letters = set(font.getBestCmap())
    options = subset.Options()
    options.layout_features = ['kern', 'liga', 'calt', 'ccmp', 'locl', 'mark', 'mkmk', 'tnum']
    options.hinting = False
    cutter = subset.Subsetter(options)
    cutter.populate(unicodes=letters)
    cutter.subset(font)
    font.flavor = None
    plain = io.BytesIO(); font.save(plain); plain.seek(0)
    font = instancer.instantiateVariableFont(TTFont(plain), {'wght': (400, 700)})
    font.flavor = 'woff2'
    out = f'src/assets/fonts/{family}-latin.woff2'
    font.save(out)
    print(out, os.path.getsize(out))
