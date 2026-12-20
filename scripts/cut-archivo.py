"""Cuts the wide, extra-bold Archivo used for Stoke's numbers (Ember design).

Reads the variable Archivo (OFL) from @fontsource-variable/archivo and saves a static
instance at width 125 and weight 800 to assets/fonts/ArchivoExpanded-ExtraBold.ttf.
Run from the app folder: python3 scripts/cut-archivo.py
"""
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

SRC = "node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2"
OUT = "assets/fonts/ArchivoExpanded-ExtraBold.ttf"

font = TTFont(SRC)
axes = {a.axisTag: (a.minValue, a.maxValue) for a in font["fvar"].axes}
assert "wdth" in axes and "wght" in axes, f"missing axes: {axes}"
static = instantiateVariableFont(font, {"wdth": min(125, axes["wdth"][1]), "wght": 800})
static.flavor = None
# Name it so iOS and the web load it as one family.
for rec in static["name"].names:
    if rec.nameID in (1, 4, 16):
        rec.string = "ArchivoExpanded ExtraBold" if rec.nameID == 4 else "ArchivoExpanded"
    elif rec.nameID == 6:
        rec.string = "ArchivoExpanded-ExtraBold"
static.save(OUT)
print("saved", OUT, axes)
