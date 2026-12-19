/* ============================================================
   INICIO: sw.js — Service worker del Gestor Financiero PWA
   Qué hace: cachea el app shell (HTML, CSS, JS, iconos) para
   que la app abra sin conexión. Estrategia: red primero para
   el HTML (actualizaciones sin quedar atrapado en una versión
   vieja) y caché primero para CSS/JS/iconos versionados.
   Al cambiar archivos, sube el número de VERSION_CACHE.
   Los datos del usuario NO pasan por aquí: viven en
   localStorage y nunca se suben a ningún servidor.
   ============================================================ */
'use strict';

/* ===== INICIO: configuración del caché ===== */
var VERSION_CACHE = 'gestor-financiero-v6';
var ARCHIVOS_SHELL = [
  './',
  'index.html',
  'css/estilos.css',
  'js/datos.js',
  'js/analisis.js',
  'js/app.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-180.png'
];
/* ===== FIN: configuración del caché ===== */

/* ===== INICIO: instalación — precarga el app shell ===== */
self.addEventListener('install', function(evento){
  evento.waitUntil(
    caches.open(VERSION_CACHE)
      .then(function(cache){ return cache.addAll(ARCHIVOS_SHELL); })
      .then(function(){ return self.skipWaiting(); })
  );
});
/* ===== FIN: instalación ===== */

/* ===== INICIO: activación — borra cachés de versiones viejas ===== */
self.addEventListener('activate', function(evento){
  evento.waitUntil(
    caches.keys().then(function(claves){
      return Promise.all(claves.map(function(clave){
        return clave === VERSION_CACHE ? null : caches.delete(clave);
      }));
    }).then(function(){ return self.clients.claim(); })
  );
});
/* ===== FIN: activación ===== */

/* ===== INICIO: fetch — red primero en navegación, caché en assets ===== */
self.addEventListener('fetch', function(evento){
  var url = new URL(evento.request.url);
  /* Solo intercepta peticiones GET del mismo origen.
     Highcharts y fuentes (CDN) van directo a la red. */
  if (evento.request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (evento.request.mode === 'navigate'){
    evento.respondWith(
      fetch(evento.request)
        .then(function(respuesta){
          var copia = respuesta.clone();
          caches.open(VERSION_CACHE).then(function(cache){ cache.put('index.html', copia); });
          return respuesta;
        })
        .catch(function(){ return caches.match('index.html'); })
    );
    return;
  }

  evento.respondWith(
    caches.match(evento.request).then(function(enCache){
      var deRed = fetch(evento.request).then(function(respuesta){
        if (respuesta && respuesta.status === 200){
          var copia = respuesta.clone();
          caches.open(VERSION_CACHE).then(function(cache){ cache.put(evento.request, copia); });
        }
        return respuesta;
      }).catch(function(){ return enCache; });
      return enCache || deRed;
    })
  );
});
/* ===== FIN: fetch ===== */

/* ============================================================
   FIN: sw.js
   ============================================================ */
