# Regenerates js/fonts.js (Google Fonts inlined as base64 woff2, latin + latin-ext + cyrillic).
# Usage: python3 tools/genfonts.py js/fonts.js   — edit the `fams` list to add/remove fonts,
# then add the family name to window.FONTS in js/templates.js.
import re, base64, urllib.request, json, sys
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"
fams = ["Great+Vibes","Marck+Script","Caveat:wght@400..700","Bad+Script","Lobster",
        "Playfair+Display:ital,wght@0,400..900;1,400..900",
        "Cormorant+Garamond:ital,wght@0,300..700;1,300..700",
        "Lora:ital,wght@0,400..700;1,400..700","Montserrat:ital,wght@0,300..700;1,300..700"]
url = "https://fonts.googleapis.com/css2?" + "&".join("family="+f for f in fams) + "&display=block"
css = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent":UA})).read().decode()
blocks = re.findall(r"/\* ([\w-]+) \*/\s*(@font-face \{.*?\})", css, re.S)
out=[]; total=0
for subset, block in blocks:
    if subset not in ("latin","latin-ext","cyrillic"): continue
    m = re.search(r"url\((https://[^)]+)\)", block)
    data = urllib.request.urlopen(m.group(1)).read(); total+=len(data)
    block = block.replace(m.group(1), "data:font/woff2;base64,"+base64.b64encode(data).decode())
    out.append(block)
js = "/* Embedded web fonts (Google Fonts, OFL). Inlined so PNG export works even from file:// */\n(function(){var s=document.createElement('style');s.id='embedded-fonts';s.textContent=" + json.dumps("\n".join(out)) + ";document.head.appendChild(s);})();\n"
open(sys.argv[1],"w").write(js)
print(len(out),"faces", total//1024,"KB raw")
