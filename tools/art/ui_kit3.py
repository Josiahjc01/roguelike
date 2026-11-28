"""Tapkeep ui_kit3: hand-authored pixel UI pieces (Game Dev, v3 screen rebuild).
Original art drawn pixel-by-pixel with PIL in the locked 25-colour palette (GEMINI_ART_RULES.md).
Outputs ui_kit3.png + ui_kit3.json (Phaser JSON hash atlas, with nine-slice borders in meta.slices)."""
import json, sys
from PIL import Image, ImageDraw

PAL = dict(
    o='#2a1a14', d='#4a2e22', m='#6e4630', l='#9a6a44', L='#c8925c', s='#b5a07a', p='#d8cca2', P='#ece2c2',
    c='#f8f0da', b='#7c9cc0', B='#aaccdf', g='#4e6e46', G='#7c9a5a', h='#a4ba76', k='#2f5a2a', K='#4c8a34',
    j='#80bc4c', t='#b8643c', r='#844030', R='#cc3a2e', y='#b07a24', Y='#eab544', e='#6f6a6a', E='#bab4aa', i='#48403e')

def rgba(ch):
    v = PAL[ch]
    return (int(v[1:3], 16), int(v[3:5], 16), int(v[5:7], 16), 255)

def canvas(w, h):
    return Image.new('RGBA', (w, h), (0, 0, 0, 0))

def px(im, x, y, ch):
    if 0 <= x < im.width and 0 <= y < im.height:
        im.putpixel((x, y), rgba(ch))

def rect(im, x0, y0, x1, y1, ch):  # inclusive
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            px(im, x, y, ch)

def box(im, x0, y0, x1, y1, ch):
    for x in range(x0, x1 + 1):
        px(im, x, y0, ch); px(im, x, y1, ch)
    for y in range(y0, y1 + 1):
        px(im, x0, y, ch); px(im, x1, y, ch)

def clear(im, x, y):
    im.putpixel((x, y), (0, 0, 0, 0))

def ascii_art(rows, im=None, ox=0, oy=0):
    h = len(rows); w = max(len(r) for r in rows)
    im = im or canvas(w, h)
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != '.' and ch != ' ':
                px(im, ox + x, oy + y, ch)
    return im

def outline(im, ch='o'):
    """Auto 1px outline around every opaque pixel (4-neighbour)."""
    src = im.copy()
    W, H = im.size
    for y in range(H):
        for x in range(W):
            if src.getpixel((x, y))[3]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < W and 0 <= ny < H and src.getpixel((nx, ny))[3]:
                    px(im, x, y, ch)
                    break
    return im

# ---------------------------------------------------------------- frames

def modal():
    # 24x24 parchment modal, 2px dark border, bevel, rounded corners. slice 6
    im = canvas(24, 24)
    rect(im, 0, 0, 23, 23, 'o')
    rect(im, 1, 1, 22, 22, 'm')
    rect(im, 2, 2, 21, 21, 'o')
    rect(im, 3, 3, 20, 20, 'P')
    for x in range(3, 21): px(im, x, 3, 'c'); px(im, x, 20, 's')
    for y in range(3, 21): px(im, 3, y, 'c'); px(im, 20, y, 's')
    px(im, 1, 1, 'l'); px(im, 2, 1, 'l'); px(im, 1, 2, 'l')
    for (x, y) in ((0, 0), (23, 0), (0, 23), (23, 23)): clear(im, x, y)
    # tiny gold rivets on the wood ring corners
    return im, dict(l=6, r=6, t=6, b=6)

def card():
    # flat inner card (parchment, thin brown line) for grouped stats. slice 3
    im = canvas(12, 12)
    rect(im, 0, 0, 11, 11, 's')
    rect(im, 1, 1, 10, 10, 'p')
    for x in range(1, 11): px(im, x, 1, 'P')
    return im, dict(l=3, r=3, t=3, b=3)

def tab(active):
    # 28x18 wood folder tab, open at the bottom. slice l5 r5 t5 b2
    im = canvas(28, 18)
    fill, hi, sh = ('L', 'P', 'l') if active else ('m', 'l', 'd')
    rect(im, 1, 1, 26, 17, 'o')
    rect(im, 2, 2, 25, 17, fill)
    for x in range(3, 25): px(im, x, 2, hi)
    for y in range(3, 17): px(im, 2, y, hi); px(im, 25, y, sh)
    clear(im, 1, 1); clear(im, 26, 1); px(im, 2, 2, 'o'); px(im, 25, 2, 'o')
    if not active:
        for x in range(1, 27): px(im, x, 17, 'o')
    return im, dict(l=5, r=5, t=5, b=2)

def tile(kind):
    # 20x20 framed icon tile. slice 4
    im = canvas(20, 20)
    border = {'norm': 'm', 'gold': 'Y', 'lock': 'e', 'dark': 'd'}[kind]
    fill = {'norm': 'p', 'gold': 'P', 'lock': 's', 'dark': 'i'}[kind]
    hi = {'norm': 'P', 'gold': 'c', 'lock': 'p', 'dark': 'e'}[kind]
    sh = {'norm': 's', 'gold': 'p', 'lock': 'E', 'dark': 'o'}[kind]
    rect(im, 0, 0, 19, 19, 'o')
    rect(im, 1, 1, 18, 18, border)
    if kind == 'gold':
        for x in range(1, 19): px(im, x, 1, 'c') if x % 5 == 0 else None
    rect(im, 2, 2, 17, 17, 'o')
    rect(im, 3, 3, 16, 16, fill)
    for x in range(3, 17): px(im, x, 3, hi); px(im, x, 16, sh)
    for y in range(3, 17): px(im, 3, y, hi); px(im, 16, y, sh)
    for (x, y) in ((0, 0), (19, 0), (0, 19), (19, 19)): clear(im, x, y)
    return im, dict(l=4, r=4, t=4, b=4)

def pip(on):
    im = canvas(5, 5)
    rect(im, 0, 0, 4, 4, 'o')
    if on:
        rect(im, 1, 1, 3, 3, 'm'); px(im, 1, 1, 'L')
    else:
        rect(im, 1, 1, 3, 3, 'P')
    return im, None

def pip_gold():
    im = canvas(5, 5)
    rect(im, 0, 0, 4, 4, 'o'); rect(im, 1, 1, 3, 3, 'Y'); px(im, 1, 1, 'c'); px(im, 3, 3, 'y')
    return im, None

def badge():
    # small dark framed badge (e.g. WAVE 12). slice 3
    im = canvas(12, 11)
    rect(im, 0, 0, 11, 10, 'o')
    rect(im, 1, 1, 10, 9, 'd')
    for x in range(1, 11): px(im, x, 1, 'l')
    for y in range(2, 10): px(im, 1, y, 'm')
    for (x, y) in ((0, 0), (11, 0), (0, 10), (11, 10)): clear(im, x, y)
    return im, dict(l=3, r=3, t=3, b=3)

def close_btn(state):
    im = canvas(14, 14)
    rect(im, 0, 0, 13, 13, 'o')
    face, rim = {'normal': ('L', 'P'), 'hover': ('Y', 'c'), 'pressed': ('l', 'L')}[state]
    rect(im, 1, 1, 12, 12, 'm')
    rect(im, 2, 2, 11, 11, face)
    for x in range(2, 12): px(im, x, 2, rim)
    for y in range(2, 12): px(im, 2, y, rim)
    off = 1 if state == 'pressed' else 0
    for k in range(5):
        for (x, y) in ((4 + k, 4 + k + off), (5 + k, 4 + k + off), (9 - k, 4 + k + off), (8 - k, 4 + k + off)):
            px(im, x, y, 'o')
    for (x, y) in ((0, 0), (13, 0), (0, 13), (13, 13)): clear(im, x, y)
    return im, None

def sq_btn(state):
    # 18x18 small wood square button (pause, arrows). slice 5
    im = canvas(18, 18)
    face, hi, sh = {'normal': ('l', 'L', 'm'), 'hover': ('L', 'P', 'l'), 'pressed': ('m', 'l', 'd')}[state]
    rect(im, 0, 0, 17, 17, 'o')
    rect(im, 1, 1, 16, 16, face)
    for x in range(1, 17): px(im, x, 1, hi); px(im, x, 16, sh)
    for y in range(1, 17): px(im, 1, y, hi); px(im, 16, y, sh)
    for (x, y) in ((0, 0), (17, 0), (0, 17), (17, 17)): clear(im, x, y)
    return im, dict(l=5, r=5, t=5, b=5)

def scroll_track():
    im = canvas(6, 12)
    rect(im, 0, 0, 5, 11, 'o'); rect(im, 1, 1, 4, 10, 's'); 
    for y in range(1, 11): px(im, 1, y, 'l')
    clear(im, 0, 0); clear(im, 5, 0); clear(im, 0, 11); clear(im, 5, 11)
    return im, dict(l=2, r=2, t=3, b=3)

def scroll_thumb():
    im = canvas(6, 12)
    rect(im, 0, 0, 5, 11, 'o'); rect(im, 1, 1, 4, 10, 'l')
    for y in range(1, 11): px(im, 1, y, 'L')
    for y in range(1, 11): px(im, 4, y, 'm')
    px(im, 2, 5, 'm'); px(im, 3, 5, 'm'); px(im, 2, 7, 'm'); px(im, 3, 7, 'm')
    clear(im, 0, 0); clear(im, 5, 0); clear(im, 0, 11); clear(im, 5, 11)
    return im, dict(l=2, r=2, t=3, b=3)

def wood_bar():
    # 32x24 dark wood HUD plank with grain + gold rivets. slice l6 r6 t5 b5
    im = canvas(32, 24)
    rect(im, 0, 0, 31, 23, 'd')
    for x in range(32): px(im, x, 0, 'o'); px(im, x, 1, 'l'); px(im, x, 22, 'm'); px(im, x, 23, 'o')
    for x in range(2, 30, 1):
        if x % 7 in (0, 1, 2): px(im, x, 7, 'm')
        if x % 9 in (3, 4, 5, 6): px(im, x, 13, 'm')
        if x % 6 in (1, 2): px(im, x, 18, 'm')
    for y in range(24): px(im, 0, y, 'o'); px(im, 31, y, 'o')
    for (x, y) in ((3, 4), (28, 4), (3, 19), (28, 19)):
        px(im, x, y, 'Y'); px(im, x + 1, y, 'y'); px(im, x, y + 1, 'y'); px(im, x + 1, y + 1, 'o')
    return im, dict(l=6, r=6, t=5, b=5)

def wood_frame():
    # 24x24 playfield frame, 5px wood border, hollow centre. slice 6
    im = canvas(24, 24)
    rect(im, 0, 0, 23, 23, 'o')
    rect(im, 1, 1, 22, 22, 'm')
    rect(im, 2, 2, 21, 21, 'l')
    rect(im, 3, 3, 20, 20, 'm')
    rect(im, 4, 4, 19, 19, 'o')
    for x in range(5, 19):
        for y in range(5, 19): clear(im, x, y)
    for x in range(2, 22): px(im, x, 2, 'L')
    for (x, y) in ((2, 2), (20, 2), (2, 20), (20, 20)): px(im, x, y, 'Y'); px(im, x + 1, y + 1, 'y')
    return im, dict(l=6, r=6, t=6, b=6)

def slot(state):
    # 30x26 quick-buy recess. slice 5
    im = canvas(30, 26)
    rect(im, 0, 0, 29, 25, 'o')
    fill = {'normal': 'i', 'ready': 'm', 'press': 'o'}[state]
    rect(im, 1, 1, 28, 24, fill)
    for x in range(1, 29): px(im, x, 1, 'o' if state != 'ready' else 'l'); px(im, x, 24, 'l' if state != 'press' else 'm')
    for y in range(1, 25): px(im, 1, y, 'o' if state != 'ready' else 'l'); px(im, 28, y, 'm')
    if state == 'ready':
        box(im, 0, 0, 29, 25, 'Y')
    for (x, y) in ((0, 0), (29, 0), (0, 25), (29, 25)): clear(im, x, y)
    return im, dict(l=5, r=5, t=5, b=5)

def bar_track():
    im = canvas(12, 8)
    rect(im, 0, 0, 11, 7, 'o'); rect(im, 1, 1, 10, 6, 'i')
    for x in range(1, 11): px(im, x, 1, 'o')
    clear(im, 0, 0); clear(im, 11, 0); clear(im, 0, 7); clear(im, 11, 7)
    return im, dict(l=3, r=3, t=3, b=3)

def bar_fill(kind):
    im = canvas(4, 6)
    main, hi, lo = {'red': ('R', 't', 'r'), 'teal': ('b', 'B', 'i'), 'gold': ('Y', 'c', 'y'), 'green': ('K', 'j', 'k')}[kind]
    rect(im, 0, 0, 3, 5, main)
    for x in range(4): px(im, x, 0, hi); px(im, x, 5, lo)
    return im, dict(l=1, r=1, t=2, b=2)

def sparkle():
    return ascii_art(['.c.', 'cBc', '.c.']), None

def divider():
    im = canvas(8, 2)
    rect(im, 0, 0, 7, 0, 'l'); rect(im, 0, 1, 7, 1, 'c')
    return im, dict(l=1, r=1, t=0, b=0)

# ---------------------------------------------------------------- icons (16x16), auto outlined

def icon(rows):
    im = canvas(16, 16)
    ascii_art(rows, im)
    return outline(im)

ICONS = {
 'icon_gear': [
  '................',
  '.......EE.......',
  '...EE.EEEE.EE...',
  '...EEEEEEEEEE...',
  '....EEEeeEEEe...',
  '..EEEEe..eEEEe..',
  '.EEEEe....eEEee.',
  '..EEEe....eEEe..',
  '..EEEe....eEEe..',
  '.EEEEEe..eEEEee.',
  '..EEEEEeeEEEee..',
  '...EEEEEEEEEe...',
  '...EeeEEEEeee...',
  '...ee.EeEe.ee...',
  '.......ee.......',
  '................'],
 'icon_door': [
  '................',
  '.....EEEEEE.....',
  '...EEemmmmeEE...',
  '..EemmlmmlmmeE..',
  '..EmmmlmmlmmmE..',
  '..EmlmlmmlmlmE..',
  '..EmlmlmmlmlmE..',
  '..EmlmlmmlmlmE..',
  '..EmlmlmmlYYmE..',
  '..EmlmlmmlYymE..',
  '..EmlmlmmlmlmE..',
  '..EmlmlmmlmlmE..',
  '..EmlmlmmlmlmE..',
  '..EmmmmmmmmmmE..',
  '.eeeeeeeeeeeeee.',
  '................'],
 'icon_book': [
  '................',
  '................',
  '...tttttttttt...',
  '..rtttttttttcc..',
  '..rtYYYYYYttcp..',
  '..rtYttttYttcp..',
  '..rtYtYYtYttcp..',
  '..rtYttttYttcp..',
  '..rtYYYYYYttcp..',
  '..rttttttttttcp.',
  '..rttttttttttcp.',
  '..rttttttttttcp.',
  '..rrrrrrrrrrrcp.',
  '...ccccccccccp..',
  '................',
  '................'],
 'icon_chest': [
  '................',
  '................',
  '....LLLLLLLL....',
  '...LllllllllL...',
  '..LlllyyylllmL..',
  '..ymmmyYymmmmy..',
  '..yyyyyYyyyyyy..',
  '..lLLLyYyLLLLl..',
  '..lllLyyylllLl..',
  '..lmmmmmmmmmml..',
  '..ylllllllllly..',
  '..yllllllllllY..',
  '..ymmmmmmmmmmy..',
  '..yyyyyyyyyyyy..',
  '................',
  '................'],
 'icon_lock': [
  '................',
  '.....EEEEEE.....',
  '....EeeeeeeE....',
  '....Ee....eE....',
  '....Ee....eE....',
  '....Ee....eE....',
  '...YYYYYYYYYY...',
  '...YccYYYYYYy...',
  '...YcYYooYYYy...',
  '...YYYYooYYYy...',
  '...YYYYYoYYYy...',
  '...YYYYYoYYYy...',
  '...YYYYYYYYYy...',
  '...yyyyyyyyyy...',
  '................',
  '................'],
 'icon_mug': [
  '................',
  '....cc.cc.c.....',
  '...cccccccccc...',
  '...ccPcccPccc...',
  '...LLLLLLLLLL...',
  '...LmmmmmmmmLEE.',
  '...LLLLLLLLLL.E.',
  '...LLcLLLLLLL.E.',
  '...LLcLLLLLLL.E.',
  '...LLLLLLLLLL.E.',
  '...LmmmmmmmmLEE.',
  '...LLLLLLLLLL...',
  '...llllllllll...',
  '................',
  '................',
  '................'],
 'icon_flask': [
  '................',
  '......LLLL......',
  '.......EE.......',
  '.......cE.......',
  '.......cE.......',
  '......cBEE......',
  '.....cBBBBE.....',
  '....cBBBBBBE....',
  '...cbbbbbbbbE...',
  '...bbcbbbbbbb...',
  '...bbbbbbcbbb...',
  '...bbbcbbbbbb...',
  '....bbbbbbbb....',
  '.....bbbbbb.....',
  '................',
  '................'],
 'icon_gem': [
  '................',
  '................',
  '.....cBBBBb.....',
  '....cBBcBBBb....',
  '...cBBcBBBBbb...',
  '..BBBBBBBBBbbb..',
  '..bBBBBBBBbbbb..',
  '...bBBBBBbbbb...',
  '....bBBBbbbb....',
  '.....bBBbbb.....',
  '......bbbb......',
  '.......bb.......',
  '................',
  '................',
  '................',
  '................'],
 'icon_pause': [
  '................',
  '................',
  '................',
  '....ccc..ccc....',
  '....cPc..cPc....',
  '....cPc..cPc....',
  '....cPc..cPc....',
  '....cPc..cPc....',
  '....cPc..cPc....',
  '....cPc..cPc....',
  '....cPc..cPc....',
  '....ccc..ccc....',
  '................',
  '................',
  '................',
  '................'],
 'icon_scroll': [
  '................',
  '................',
  '..LLppppppppp...',
  '.LcLPPPPPPPPPp..',
  '.LLLppppppppPp..',
  '..LpPssssssPp...',
  '...pPPPPPPPPp...',
  '...pPssssssPp...',
  '...pPPPPPPPPp...',
  '...pPsssssPPp...',
  '...pPPPPPPPPpL..',
  '..ppppppppppLcL.',
  '..sssssssssssLL.',
  '................',
  '................',
  '................'],
 'icon_chart': [
  '................',
  '................',
  '..........YY....',
  '..........Yy....',
  '......GG..Yy....',
  '......Gg..Yy....',
  '......Gg..Yy....',
  '..RR..Gg..Yy....',
  '..Rr..Gg..Yy....',
  '..Rr..Gg..Yy....',
  '..Rr..Gg..Yy....',
  '..Rr..Gg..Yy....',
  '.mmmmmmmmmmmmm..',
  '................',
  '................',
  '................'],
 'icon_speaker': [
  '................',
  '................',
  '.......E........',
  '......EE....c...',
  '.....EEE..c..c..',
  '..eEEEEE...c..c.',
  '..eEEEEE.c..c.c.',
  '..eEEEEE.c..c.c.',
  '..eEEEEE...c..c.',
  '..eeeeEE..c..c..',
  '.....eEE....c...',
  '......eE........',
  '.......e........',
  '................',
  '................',
  '................'],
 'icon_note': [
  '................',
  '................',
  '......dddddd....',
  '......dmmmmd....',
  '......d....d....',
  '......d....d....',
  '......d....d....',
  '......d....d....',
  '......d....d....',
  '....ddd..ddd....',
  '...dmmd.dmmd....',
  '...dddd.dddd....',
  '................',
  '................',
  '................',
  '................'],
 'icon_window': [
  '................',
  '................',
  '..mmmmmmmmmmmm..',
  '..mRmYmGmmmmmm..',
  '..mmmmmmmmmmmm..',
  '..mBBBBBBBBBBm..',
  '..mBcBBBBBBBBm..',
  '..mBBBBBBBBBBm..',
  '..mBBBBBBBBBBm..',
  '..mGGGGGGGGGGm..',
  '..mhGGGGGGGGGm..',
  '..mmmmmmmmmmmm..',
  '.......mm.......',
  '.....mmmmmm.....',
  '................',
  '................'],
 'icon_shake': [
  '................',
  '................',
  '..c.....c.....c.',
  '.c.....c.....c..',
  '..c.....c.....c.',
  '................',
  '....eeeeeeee....',
  '...eEEEEEEEEe...',
  '...eEoEEEEoEe...',
  '...eEEEEEEEEe...',
  '...eEEooooEEe...',
  '...eEEEEEEEEe...',
  '....eeeeeeee....',
  '..c.....c.....c.',
  '.c.....c.....c..',
  '................'],
 'icon_motion': [
  '................',
  '................',
  '.....YYYYYY.....',
  '....YccYYYYY....',
  '...YcYYYYYYYy...',
  '...YYYYoYYYYy...',
  '...YYYYoYYYYy...',
  '...YYYYoooYYy...',
  '...YYYYYYYYYy...',
  '...YYYYYYYYYy...',
  '....YYYYYYYy....',
  '.....yyyyyy.....',
  '................',
  '................',
  '................',
  '................'],
 'icon_play': [
  '................',
  '................',
  '....c...........',
  '....cPc.........',
  '....cPPPc.......',
  '....cPPPPPc.....',
  '....cPPPPPPPc...',
  '....cPPPPPPPPc..',
  '....cPPPPPPPc...',
  '....cPPPPPc.....',
  '....cPPPc.......',
  '....cPc.........',
  '....c...........',
  '................',
  '................',
  '................'],
 'icon_tree': [
  '................',
  '.......YY.......',
  '......YccY......',
  '......YYYY......',
  '.......mm.......',
  '...mmmmmmmmmm...',
  '...m........m...',
  '..YYY..YY..YYY..',
  '..YcY.YccY.YcY..',
  '..YYY..YY..YYY..',
  '...m...mm...m...',
  '...m...mm...m...',
  '..LLL.LLLL.LLL..',
  '..LLL.LLLL.LLL..',
  '................',
  '................'],
 'icon_back': [
  '................',
  '................',
  '.....c..........',
  '....cc..........',
  '...cPcccccc.....',
  '..cPPPPPPPPcc...',
  '...cPcccccPPc...',
  '....cc.....cPc..',
  '.....c......cPc.',
  '.............cc.',
  '.............cc.',
  '............cPc.',
  '..........ccPc..',
  '.........cccc...',
  '................',
  '................'],
}

PROPS = {
 'prop_potion': [
  '.....LL.....',
  '.....LL.....',
  '....EEEE....',
  '.....cE.....',
  '.....cE.....',
  '....cRRE....',
  '...cRRRRE...',
  '..cRRcRRRR..',
  '..RRRRRRRR..',
  '..RRRRRcRR..',
  '..RRRRRRRR..',
  '..rRRRRRRr..',
  '...rRRRRr...',
  '....rrrr....'],
 'prop_potion_green': [
  '....LL....',
  '....EE....',
  '....cE....',
  '....cE....',
  '...cKKE...',
  '..cKjKKE..',
  '..KKKKKK..',
  '..KKKjKK..',
  '..kKKKKk..',
  '...kkkk...'],
 'prop_books': [
  '......................',
  '..ccccccccccccccccc...',
  '..tttttttttttttttttc..',
  '..tYYtttttttttttYYtc..',
  '..rrrrrrrrrrrrrrrrrc..',
  '....pcccccccccccccccc.',
  '....bbbbbbbbbbbbbbbbbc',
  '....bYbbbbbbbbbbbbYbbc',
  '....iiiiiiiiiiiiiiiiic',
  '.cccccccccccccccccc...',
  '.GGGGGGGGGGGGGGGGGGc..',
  '.GYYGGGGGGGGGGGGYYGc..',
  '.gggggggggggggggggggc.',
  '......................'],
 'prop_astrolabe': [
  '........Y.........',
  '.......YcY........',
  '.....yYYYYYy......',
  '....yY.....Yy.....',
  '...yY...b...Yy....',
  '...Y...bBb...Y....',
  '..yY..yYYYy..Yy...',
  '..Y..yY.c.Yy..Y...',
  '..YyyYYcYcYYyyY...',
  '..Y..yY.c.Yy..Y...',
  '..yY..yYYYy..Yy...',
  '...Y.........Y....',
  '...yY.......Yy....',
  '....yYYYYYYYy.....',
  '.......mm.........',
  '.......mm.........',
  '.....mmllmm.......',
  '....mmmmmmmm......'],
 'prop_candle': [
  '...Y...',
  '..YcY..',
  '..YcY..',
  '...y...',
  '..ccc..',
  '..cPc..',
  '..cPc..',
  '..cPc..',
  '..cPc..',
  '.EEEEE.',
  'EeeeeeE'],
}

def prop(rows):
    h = len(rows) + 2; w = max(len(r) for r in rows) + 2
    im = canvas(w, h)
    ascii_art(rows, im, 1, 1)
    return outline(im)

def build(out_png, out_json):
    pieces = []
    def add(name, img_slices):
        img, slices = img_slices if isinstance(img_slices, tuple) else (img_slices, None)
        pieces.append((name, img, slices))
    add('modal', modal()); add('card', card())
    add('tab_on', tab(True)); add('tab_off', tab(False))
    for k in ('norm', 'gold', 'lock', 'dark'): add(f'tile_{k}', tile(k))
    add('pip_on', pip(True)); add('pip_off', pip(False)); add('pip_gold', pip_gold())
    add('badge', badge())
    for s in ('normal', 'hover', 'pressed'): add(f'close_{s}', close_btn(s))
    for s in ('normal', 'hover', 'pressed'): add(f'sq_{s}', sq_btn(s))
    add('scroll_track', scroll_track()); add('scroll_thumb', scroll_thumb())
    add('wood_bar', wood_bar()); add('wood_frame', wood_frame())
    for s in ('normal', 'ready', 'press'): add(f'slot_{s}', slot(s))
    add('bar_track', bar_track())
    for k in ('red', 'teal', 'gold', 'green'): add(f'bar_fill_{k}', bar_fill(k))
    add('sparkle', sparkle()); add('divider', divider())
    for name, rows in ICONS.items(): add(name, icon(rows))
    for name, rows in PROPS.items(): add(name, prop(rows))
    # shelf packing
    W = 256; x = y = rowh = 0
    placed = []
    for name, img, sl in pieces:
        if x + img.width > W:
            x = 0; y += rowh + 1; rowh = 0
        placed.append((name, img, sl, x, y))
        x += img.width + 1; rowh = max(rowh, img.height)
    H = y + rowh
    sheet = canvas(W, H)
    frames = {}; slices = {}
    for name, img, sl, px_, py_ in placed:
        sheet.paste(img, (px_, py_), img)
        frames[name] = dict(frame=dict(x=px_, y=py_, w=img.width, h=img.height), rotated=False, trimmed=False,
                            spriteSourceSize=dict(x=0, y=0, w=img.width, h=img.height), sourceSize=dict(w=img.width, h=img.height))
        if sl: slices[name] = sl
    sheet.save(out_png)
    meta = dict(app='hand-authored pixel art (art/ui/src/ui_kit3.py, Game Dev v3)', image='ui_kit3.png', format='RGBA8888',
                size=dict(w=W, h=H), scale='1', palette='locked 25-colour Tapkeep palette (GEMINI_ART_RULES.md)', slices=slices,
                usage='modal = parchment modal; tab_on/off = folder tabs; tile_* = framed icon tiles; pip_* = level pips; badge = wave badge; close_* = close X; sq_* = small square buttons; scroll_* = list scrollbar; wood_bar = HUD planks; wood_frame = playfield frame; slot_* = quick-buy slots; bar_* = HP/progress bars; icon_* 16x16; prop_* lab decorations')
    json.dump(dict(frames=frames, meta=meta), open(out_json, 'w'), indent=1)
    print('wrote', out_png, W, H, len(frames))

if __name__ == '__main__':
    build(sys.argv[1], sys.argv[2])
