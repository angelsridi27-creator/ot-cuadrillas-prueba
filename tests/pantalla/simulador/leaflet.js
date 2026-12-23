(function(){
  const reg = window.__L = { lineas: [], marcadores: [], ets: [], vistas: [] };
  class Capa { constructor(t,o){ this.t=t; this.o=o||{}; this.ev={}; this.hijos=[]; }
    addTo(m){ m.hijos && m.hijos.push(this); return this; } remove(){ return this; } on(e,f){ this.ev[e]=f; return this; }
    fire(e){ this.ev[e] && this.ev[e](); } bindTooltip(t){ this.tip=t; return this; } setStyle(s){ Object.assign(this.o,s); return this; }
    bringToFront(){ return this; } bringToBack(){ return this; } setIcon(i){ this.o.icon=i; return this; } setRadius(r){ this.o.radius=r; return this; }
    clearLayers(){ this.hijos.length=0; return this; } eachLayer(f){ this.hijos.forEach(f); return this; }
    getBounds(){ return 'b'; } getLatLng(){ return this.ll; } }
  class Mapa extends Capa { constructor(el){ super('map'); el.innerHTML='<div class="stub-mapa">mapa</div>'; this.z=7; }
    fitBounds(b){ reg.vistas.push('fit'); return this; } setView(p,z){ reg.vistas.push('view'); this.z=z; return this; } getZoom(){ return this.z; } remove(){ reg.destruido=true; }
    setMaxBounds(){ return this; } invalidateSize(){ return this; }
    createPane(){ return document.createElement('div'); } getSize(){ return { x: 0, y: 0 }; } containerPointToLayerPoint(p){ return p; } latLngToContainerPoint(){ return { x: 0, y: 0 }; } containerPointToLatLng(){ return { lat: -32, lng: -64 }; } }
  window.L = { map: el => (reg.mapa = new Mapa(el)), canvas: () => ({}), latLngBounds: b => b, layerGroup: () => new Capa('g'),
    polygon: (g,o) => new Capa('poly',o), tileLayer: () => new Capa('tile'), DomUtil: { setPosition(){} }, control: { zoom: () => new Capa('zoom') },
    svgOverlay: () => new Capa('svg'), imageOverlay: () => { const c = new Capa('img'); c.setUrl = u => { reg.campo = u; return c; }; return c; }, divIcon: o => o,
    polyline: (g,o) => { const c = new Capa('line',o); reg.lineas.push(c); return c; },
    marker: (p,o) => { const c = new Capa('mk',o); c.ll=p; if (o.interactive!==false) reg.marcadores.push(c); return c; },
    circleMarker: (p,o) => { const c = new Capa('et',o); c.ll=p; reg.ets.push(c); return c; } };
})();
