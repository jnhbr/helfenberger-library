// Service Worker für Helfenberger's Library.
//
// Zwei Aufgaben:
//   1. Web-Push-Erinnerungen anzeigen (wie bisher).
//   2. Offline-Betrieb: die App-Hülle (index.html, Bilder, Schriften, das
//      Firebase-SDK) liegt in einem Cache, damit die App auch ohne Netz
//      startet. Die Übungsinhalte selbst kommen aus dem Firestore-Offline-
//      Cache (persistentLocalCache in index.html) — der Service Worker fasst
//      Firestore-Verkehr bewusst NICHT an.
//
// Beim Ändern dieser Datei CACHE hochzählen, sonst behalten bereits
// installierte Geräte ihre alte Dateiliste. Der Name steht auch in index.html
// (NEU_CACHE) — beide gleich halten.
//
// App-Hülle (seit 25.10.2026): Netz zuerst, Cache nur als Rückfall (offline oder Netz
// langsamer als 3 Sekunden). Vorher kam die Hülle SOFORT aus dem Cache und wurde im
// Hintergrund aufgefrischt – dabei blieb auf manchen Geräten (Safari) eine alte Fassung hängen.
// Die Nachfrage ist günstig: Ist die Datei unverändert, antwortet GitHub nur mit «304».

// Ausgelagerte Dateien (seit 25.11.2026, v7): index.html bindet app/stil.css, app/daten.js …
// mit einem Stempel ?v=<hash> ein (admin/versionen.js). Neuer Stempel = neue Adresse = frisch
// aus dem Netz. Beim Ablegen fliegt die alte Fassung derselben Datei aus dem Cache, und mit
// jeder neuen App-Hülle werden ihre app/-Dateien gleich mitgeholt (damit es auch offline passt).
var CACHE = 'hl-app-v7';
var SHELL = 'index.html';

var PRECACHE = [
  'index.html',
  'manifest.json',
  'assets/logo.png',
  'assets/background.jpg',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icon-180.png'
];

// Fremde Hosts, von denen gecacht werden darf. Alles andere (vor allem
// firestore.googleapis.com und die Auth-Endpunkte) läuft unangetastet durch —
// ein zwischengespeicherter Firestore-Aufruf wäre schlicht falsch.
// Schriften und Bibliotheken liegen seit 08.10.2026 im eigenen Ordner
// (assets/vendor/), fremd bleibt nur das Firebase-SDK.
var CACHEABLE_HOSTS = [
  'www.gstatic.com'
];

self.addEventListener('install', function(event){
  event.waitUntil(
    caches.open(CACHE).then(function(cache){
      // Einzeln statt addAll: fehlt eine Datei, soll trotzdem der Rest landen.
      return Promise.all(PRECACHE.map(function(url){
        return cache.add(new Request(url, {cache:'reload'})).catch(function(){});
      }));
    }).then(function(){
      return caches.open(CACHE).then(function(c){ return c.match(SHELL); }).then(function(r){ return r ? appDateienVorladen(r) : null; });
    }).then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function(event){
  event.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.map(function(k){ return k === CACHE ? null : caches.delete(k); }));
    }).then(function(){ return self.clients.claim(); })
  );
});

function networkFirst(request){
  return fetch(request).then(function(res){
    if(res && res.ok){
      var copy = res.clone();
      caches.open(CACHE).then(function(c){ c.put(request, copy); });
    }
    return res;
  }).catch(function(){
    // Nie die App-Hülle als Ersatz für eine andere Seite liefern (02.12.2026): sonst startete
    // die ganze Library z.B. unter geometrie-koerper/ im Werkzeug-Rahmen, lud dort ihre
    // app/-Dateien vom falschen Ort und brach ab (Fehler-Log «reading 'aktiv'»).
    return caches.match(request).then(function(hit){
      return hit || offlineSeite();
    });
  });
}
function offlineSeite(){
  return new Response('<!doctype html><html lang="de-CH"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Keine Verbindung</title></head>' +
    '<body style="font-family:system-ui,sans-serif;text-align:center;padding:40px 16px;color:#333">' +
    '<p style="font-size:1.2em">📡 Keine Verbindung – die Seite konnte nicht geladen werden.</p>' +
    '<button onclick="location.reload()" style="font-size:1em;padding:8px 18px;border-radius:8px;border:1px solid #999;background:#fff;cursor:pointer">🔄 Nochmals versuchen</button>' +
    '</body></html>', { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

// Ablegen im Cache; bei «…?v=<stempel>» die älteren Fassungen derselben Datei entfernen.
function ablegen(request, res){
  return caches.open(CACHE).then(function(c){
    return c.put(request, res).then(function(){
      var u = new URL(typeof request === 'string' ? request : request.url, self.location.href);
      if(!/[?&]v=/.test(u.search)) return;
      return c.keys().then(function(keys){
        return Promise.all(keys.map(function(k){
          var ku = new URL(k.url);
          return (ku.origin === u.origin && ku.pathname === u.pathname && ku.search !== u.search) ? c.delete(k) : null;
        }));
      });
    });
  }).catch(function(){});
}
// Die app/-Dateien einer App-Hülle holen, die noch nicht im Cache liegen.
function appDateienVorladen(shellRes){
  return shellRes.text().then(function(t){
    var re = /["'](app\/[\w.\-\/]+\?v=\w+)["']/g, m, urls = [];
    while((m = re.exec(t))) urls.push(new URL(m[1], self.location.href).href);
    return caches.open(CACHE).then(function(c){
      return Promise.all(urls.map(function(u){
        return c.match(u).then(function(hit){
          if(hit) return null;
          return fetch(u).then(function(res){ return res && res.ok ? ablegen(u, res) : null; }).catch(function(){});
        });
      }));
    });
  }).catch(function(){});
}

// Woran eine neue Fassung erkannt wird (GitHub Pages liefert einen ETag).
function stempel(res){
  return res.headers.get('etag') || res.headers.get('last-modified') || res.headers.get('content-length') || '';
}
function meldeNeu(neu){
  return caches.open(CACHE).then(function(c){
    return c.put('hl-version', new Response(JSON.stringify({ stempel: neu, at: Date.now() }), { headers: { 'content-type': 'application/json' } }));
  }).then(function(){
    return self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  }).then(function(list){
    list.forEach(function(c){ c.postMessage({ hlNeueVersion: true, stempel: neu }); });
  }).catch(function(){});
}
// App-Hülle: zuerst das Netz (mit Nachfrage «hat sich etwas geändert?» – bei unveränderter
// Datei antwortet GitHub nur mit 304, das geht schnell). Ist das Netz weg oder nach 3 Sekunden
// noch nicht da, kommt die Kopie aus dem Cache; das Holen läuft dann im Hintergrund weiter und
// füllt den Cache für den nächsten Start. So bleibt nie eine alte Fassung hängen
// (vorher: Cache zuerst, Auffrischen im Hintergrund – das blieb bei Jan auf dem Mac stecken).
function shellAusCache(event){
  var fertig; event.waitUntil(new Promise(function(ok){ fertig = ok; }));
  var netz = fetch(SHELL, { cache: 'no-cache' }).then(function(res){
    if(res && res.ok && !res.redirected){
      var kopie = res.clone(), fuerApp = res.clone();
      return caches.open(CACHE).then(function(c){ return c.put(SHELL, kopie); }).then(function(){
        event.waitUntil(appDateienVorladen(fuerApp));
        return res;
      }, function(){ return res; });
    }
    return res;
  });
  netz.catch(function(){}).then(fertig);
  var frist = new Promise(function(ok){ setTimeout(function(){ ok(null); }, 3000); });
  return Promise.race([netz.catch(function(){ return null; }), frist]).then(function(res){
    if(res && res.ok) return res;
    return caches.open(CACHE).then(function(c){ return c.match(SHELL); }).then(function(hit){ return hit || netz; });
  });
}

function cacheFirst(request){
  return caches.match(request).then(function(hit){
    if(hit){
      // Im Hintergrund auffrischen, damit neue Bilder/Skripte nachrücken.
      fetch(request).then(function(res){
        if(res && (res.ok || res.type === 'opaque')){
          ablegen(request, res.clone());
        }
      }).catch(function(){});
      return hit;
    }
    return fetch(request).then(function(res){
      if(res && (res.ok || res.type === 'opaque')){
        ablegen(request, res.clone());
      }
      return res;
    });
  });
}

self.addEventListener('fetch', function(event){
  var req = event.request;
  if(req.method !== 'GET') return;

  var url;
  try{ url = new URL(req.url); }catch(e){ return; }
  if(url.protocol !== 'http:' && url.protocol !== 'https:') return;

  var sameOrigin = url.origin === self.location.origin;
  // Pflicht-Update-Meldung nie aus dem Cache (index.html: pflichtUpdateHolen)
  if(sameOrigin && /\/pflicht-update\.json$/.test(url.pathname)) return;

  // Die App-Hülle (Startadresse bzw. index.html im eigenen Ordner): sofort aus
  // dem Cache, im Hintergrund auffrischen — siehe oben.
  var basis = new URL(self.registration.scope).pathname;
  if(sameOrigin && (url.pathname === basis || url.pathname === basis + SHELL)){
    event.respondWith(shellAusCache(event));
    return;
  }
  // Andere Seiten (Anleitung, SVA-Werkstatt …) zuerst aus dem Netz, nur ohne
  // Netz aus dem Cache.
  if(req.mode === 'navigate'){
    event.respondWith(networkFirst(req));
    return;
  }

  if(sameOrigin){
    event.respondWith(cacheFirst(req));
    return;
  }

  if(CACHEABLE_HOSTS.indexOf(url.hostname) >= 0){
    event.respondWith(cacheFirst(req));
  }
  // alles Übrige (Firestore, Auth, Push) bleibt unberührt
});

/* ---------- Push-Erinnerungen ---------- */

self.addEventListener('push', function(event){
  var payload = {};
  try{ payload = event.data ? event.data.json() : {}; }catch(e){}
  var title = payload.title || "Helfenberger's Library";
  var options = {
    body: payload.body || 'Du hast morgen etwas fällig.',
    icon: 'assets/logo.png',
    badge: 'assets/logo.png',
    data: { url: payload.url || './' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function(event){
  event.notification.close();
  var url = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(list){
      for(var i=0;i<list.length;i++){
        if('focus' in list[i]) return list[i].focus();
      }
      if(clients.openWindow) return clients.openWindow(url);
    })
  );
});
