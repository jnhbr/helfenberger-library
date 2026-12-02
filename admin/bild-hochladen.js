#!/usr/bin/env node
/**
 * Lokale Bilder in die Library hochladen (Sammlung medien) und die Verweise ausgeben,
 * z. B. um sie in einem Material-Paket oder einer bestehenden Frage einzutragen:
 *   node admin/bild-hochladen.js graph-a.png graph-b.png
 * Ausgabe pro Datei: «m:<id>» – in einer Frage als img (Bild zur Frage) oder in ai:[…] (Antworten).
 */
const path = require('path');
const { starten } = require('./_firebase');
const { bilderHochladen } = require('./_bilder');

(async function(){
  const dateien = process.argv.slice(2);
  if(!dateien.length){ console.log('Aufruf: node admin/bild-hochladen.js bild.png [weitere …]'); process.exit(1); }
  const { admin, db, auth } = starten();
  let uid = 'admin';
  try{ uid = (await auth.getUserByEmail('helfenberger@helfenberger-library.app')).uid; }catch(e){}
  const liste = dateien.map(d => ({ obj:{}, key:'ref', pfad:path.resolve(d.replace(/^~/, process.env.HOME)) }));
  await bilderHochladen(liste, db, admin.firestore.FieldValue.serverTimestamp(), uid);
})().catch(err => { console.error('❌ ' + (err && err.message || err)); process.exit(1); });
