#!/usr/bin/env python3
"""Ordnet die Antworten der Tiefgang-Fragen nach echter Worthäufigkeit (häufig = flach, selten = tief).

Grundlage: wordfreq 3.1.1 (Robyn Speer), Daten CC BY-SA 4.0 — Wikipedia, Untertitel, News, Bücher, Web.
Aufruf im Repo:  pip install wordfreq==3.1.1 && python3 admin/tg-haeufigkeit.py
Die Grösse der sechs Stufen bleibt, nur die Verteilung der Wörter ändert sich. «Zahlentiefe» (mathe)
bleibt handsortiert: Wie oft eine Zahl geschrieben wird, sagt dort nichts.
"""
import re
from pathlib import Path
from wordfreq import zipf_frequency

datei = Path(__file__).resolve().parent.parent / 'app' / 'spiele-daten.js'
h = datei.read_text(encoding='utf-8')
start = h.index('TG_TAUCHGAENGE')
kopf, rest = h[:start], h[start:]
teile = re.split(r"(?=\{id:'[a-z]+', name:)", rest)

def haeufig(wort, sprache):
    # Mehrere Wörter schätzt wordfreq viel zu hoch («passion fruit» aus «passion» und «fruit»):
    # dann zählt das seltenste Teilwort, mit Abzug.
    teile = [t for t in re.split(r'[\s-]+', wort) if len(t) > 2]
    if len(teile) > 1:
        return min(zipf_frequency(t, sprache) for t in teile) - 1.5
    return zipf_frequency(wort, sprache)

def neu_ordnen(m, sprache):
    stufen = [[x for x in s.split(',') if x.strip()] for s in m.group(1).replace("\\'", "'").split(';')]
    alle = [w for s in stufen for w in s]
    # «a=b»: gleichwertige Schreibweisen, es zählt die häufigste
    alle.sort(key=lambda w: -max(haeufig(a.strip(), sprache) for a in w.split('=')))
    out, i = [], 0
    for s in stufen:
        out.append(','.join(alle[i:i + len(s)])); i += len(s)
    return "s:'" + ';'.join(out).replace("'", "\\'") + "'"

n = 0
for k, teil in enumerate(teile):
    m = re.match(r"\{id:'([a-z]+)'", teil)
    if not m or m.group(1) == 'mathe':
        continue
    lang = re.search(r"lang:'([a-z]+)'", teil.split('fragen:')[0])
    teile[k], c = re.subn(r"s:'((?:[^'\\]|\\.)*)'", lambda x: neu_ordnen(x, lang.group(1) if lang else 'de'), teil)
    print('%-8s %3d Fragen' % (m.group(1), c)); n += c
datei.write_text(kopf + ''.join(teile), encoding='utf-8')
print('zusammen', n)
