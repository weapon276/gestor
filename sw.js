/* ============================================================
   INICIO: sw.js — Service worker del Gestor Financiero PWA
   Qué hace: cachea el app shell (HTML, CSS, JS, iconos) para
   que la app abra sin conexión. Estrategia ANTI-MEZCLA: HTML,
   CSS y JS van RED PRIMERO (con fallback a caché sin conexión),
   así estando en línea nunca conviven un index.html nuevo con
   un app.js viejo del caché, que era lo que tronaba el arranque
   con «Cannot read properties of null (addEventListener)».
   Iconos y manifest van caché primero (cambian rara vez).
   Al cambiar archivos, sube el número de VERSION_CACHE y el
   ?v= de css/js en index.html.
   Los datos del usuario NO pasan por aquí: viven en
   localStorage y nunca se suben a ningún servidor.
   ============================================================ */
'use strict';

/* ===== INICIO: configuración del caché ===== */
var VERSION_CACHE = 'gestor-financiero-v10';
var ARCHIVOS_SHELL = [
  './',
  'index.html',
  'css/estilos.css?v=10',
  'js/datos.js?v=10',
  'js/analisis.js?v=10',
  'js/app.js?v=10',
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

/* ===== INICIO: fetch — red primero en código, caché en iconos =====
   Qué hace: navegación, HTML, CSS y JS siempre intentan la red
   primero y solo caen al caché sin conexión; así HTML y JS son
   siempre de la misma versión. El resto (iconos, manifest) va
   caché primero con actualización en segundo plano. */
function esCodigo(url, request){
  return request.mode === 'navigate' ||
    /\.(html|css|js)$/.test(url.pathname);
}
self.addEventListener('fetch', function(evento){
  var url = new URL(evento.request.url);
  /* Solo intercepta peticiones GET del mismo origen.
     Highcharts y fuentes (CDN) van directo a la red. */
  if (evento.request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (esCodigo(url, evento.request)){
    evento.respondWith(
      fetch(evento.request)
        .then(function(respuesta){
          if (respuesta && respuesta.status === 200){
            var copia = respuesta.clone();
            var clave = evento.request.mode === 'navigate' ? 'index.html' : evento.request;
            caches.open(VERSION_CACHE).then(function(cache){ cache.put(clave, copia); });
          }
          return respuesta;
        })
        .catch(function(){
          if (evento.request.mode === 'navigate') return caches.match('index.html');
          return caches.match(evento.request, {ignoreSearch:true});
        })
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
