/**
 * 🖼️ Bilder für Quizfragen, Spiel-Sets und Karteikarten hochladen (Sammlung medien,
 * siehe medRef/medHochladen in index.html). Gebraucht von material-import.js und
 *   node admin/bild-hochladen.js bild1.png [bild2.jpg …]   → gibt pro Datei «m:<id>» aus
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const MIME = { '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.gif':'image/gif', '.webp':'image/webp', '.svg':'image/svg+xml' };
function bildAlsDataUrl(pfad){
  const ext = path.extname(pfad).toLowerCase();
  let buf = fs.readFileSync(pfad), mime = MIME[ext];
  // Grafiken bis 450 KB bleiben wie sie sind; sonst mit sips verkleinern und als JPEG speichern.
  if(!mime || (buf.length > 450 * 1024 && ext !== '.svg')){
    const tmp = path.join(os.tmpdir(), 'lib-bild-' + process.pid + '.jpg');
    for(const [seite, q] of [[1600, 85], [1200, 78], [900, 70], [700, 62]]){
      execFileSync('sips', ['-Z', String(seite), '-s', 'format', 'jpeg', '-s', 'formatOptions', String(q), pfad, '--out', tmp], { stdio:'ignore' });
      buf = fs.readFileSync(tmp); mime = 'image/jpeg';
      if(buf.length <= 640 * 1024) break;
    }
    fs.unlinkSync(tmp);
  }
  if(buf.length > 700 * 1024) throw new Error('Bild zu gross (auch verkleinert): ' + pfad);
  return 'data:' + mime + ';base64,' + buf.toString('base64');
}
async function bilderHochladen(liste, db, TS, uid){
  const fertig = {};
  for(const b of liste){
    if(!fertig[b.pfad]){
      const ref = db.collection('medien').doc();
      await ref.set({ src:bildAlsDataUrl(b.pfad), vonUid:uid, am:TS });
      fertig[b.pfad] = 'm:' + ref.id;
      console.log('  🖼️  ' + path.basename(b.pfad) + ' → ' + fertig[b.pfad]);
    }
    b.obj[b.key] = fertig[b.pfad];
  }
}

module.exports = { bildAlsDataUrl, bilderHochladen };
