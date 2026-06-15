/**
 * RouteDrawer - freehand rysowanie trasy na canvasie.
 *
 * Punkty przechowywane są w znormalizowanych wspolrzednych (0..1) wzgledem
 * obszaru rysowania, dzieki czemu te same dane mozna przeskalowac do
 * dowolnego rozmiaru (podglad, finalny PNG).
 */
(function (global) {
  "use strict";

  var ROUTE_COLOR = "#FC5200";

  function RouteDrawer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.strokes = []; // tablica strokow; kazdy stroke to tablica {x, y} w 0..1
    this.current = null;
    this.drawing = false;
    this.onChange = null; // callback po kazdej zmianie trasy

    this._bind();
    this.redraw();
  }

  RouteDrawer.prototype._bind = function () {
    var self = this;

    var start = function (e) {
      e.preventDefault();
      self.drawing = true;
      self.current = [];
      self.strokes.push(self.current);
      self._addPoint(e);
    };

    var move = function (e) {
      if (!self.drawing) return;
      e.preventDefault();
      self._addPoint(e);
      self.redraw();
    };

    var end = function () {
      if (!self.drawing) return;
      self.drawing = false;
      // usun stroki z pojedynczym punktem (przypadkowe tapniecie)
      if (self.current && self.current.length < 2) {
        self.strokes.pop();
      }
      self.current = null;
      self.redraw();
      self._emitChange();
    };

    // Pointer events obsluguja zarowno mysz jak i dotyk
    this.canvas.addEventListener("pointerdown", start);
    this.canvas.addEventListener("pointermove", move);
    this.canvas.addEventListener("pointerup", end);
    this.canvas.addEventListener("pointerleave", end);
    this.canvas.addEventListener("pointercancel", end);
  };

  RouteDrawer.prototype._addPoint = function (e) {
    var rect = this.canvas.getBoundingClientRect();
    var x = (e.clientX - rect.left) / rect.width;
    var y = (e.clientY - rect.top) / rect.height;
    // przytnij do obszaru
    x = Math.max(0, Math.min(1, x));
    y = Math.max(0, Math.min(1, y));
    this.current.push({ x: x, y: y });
  };

  RouteDrawer.prototype._emitChange = function () {
    if (typeof this.onChange === "function") this.onChange();
  };

  /**
   * Rysuje wszystkie stroki jako JEDNA jednolita linia (bez efektu warstw).
   *
   * Klucz: kazdy stroke renderujemy na osobny, w pelni nieprzezroczysty bufor,
   * a nastepnie sklejamy bufory bez przezroczystosci. Dzieki temu nakladajace
   * sie pociagniecia nie ciemnieja na krawedziach (jak w prawdziwej Stravie).
   *
   * Wewnatrz pojedynczego stroka uzywamy 'destination-over', wiec kolejne
   * segmenty NIE dokladaja sie na juz pomalowanych pikselach -> brak ciemnych
   * przeciec nawet w obrebie jednego ciaglego pociagniecia.
   *
   * fn(strokeIndex) -> {points: [{px,py}...]} dostarcza wspolrzedne w px.
   */
  RouteDrawer.prototype._paintUnified = function (ctx, mappedStrokes, lineWidth) {
    if (!mappedStrokes.length) return;

    // bufor o rozmiarze docelowego canvasu
    var buf = document.createElement("canvas");
    buf.width = ctx.canvas.width;
    buf.height = ctx.canvas.height;
    var bctx = buf.getContext("2d");

    bctx.strokeStyle = ROUTE_COLOR;
    bctx.lineWidth = lineWidth;
    bctx.lineCap = "round";
    bctx.lineJoin = "round";
    // kazdy nowy pixel rysowany jest "pod" istniejacymi -> brak nakladania alpha
    bctx.globalCompositeOperation = "destination-over";

    for (var s = 0; s < mappedStrokes.length; s++) {
      var pts = mappedStrokes[s];
      if (pts.length < 2) continue;
      bctx.beginPath();
      bctx.moveTo(pts[0].px, pts[0].py);
      for (var i = 1; i < pts.length; i++) {
        bctx.lineTo(pts[i].px, pts[i].py);
      }
      bctx.stroke();
    }

    // sklej jednolity bufor na docelowy kontekst
    ctx.drawImage(buf, 0, 0);
  };

  /** Rysuje strokes na podanym kontekscie w prostokacie (ox, oy, w, h). */
  RouteDrawer.prototype.paintTo = function (ctx, ox, oy, w, h, lineWidth) {
    var mapped = [];
    for (var s = 0; s < this.strokes.length; s++) {
      var stroke = this.strokes[s];
      var pts = [];
      for (var i = 0; i < stroke.length; i++) {
        pts.push({ px: ox + stroke[i].x * w, py: oy + stroke[i].y * h });
      }
      mapped.push(pts);
    }
    this._paintUnified(ctx, mapped, lineWidth);
  };

  RouteDrawer.prototype.redraw = function () {
    var c = this.canvas;
    this.ctx.clearRect(0, 0, c.width, c.height);
    var lw = Math.round(c.width * 0.018); // ~ proporcjonalna grubosc
    this.paintTo(this.ctx, 0, 0, c.width, c.height, Math.max(4, lw));
  };

  RouteDrawer.prototype.undo = function () {
    this.strokes.pop();
    this.redraw();
    this._emitChange();
  };

  RouteDrawer.prototype.clear = function () {
    this.strokes = [];
    this.redraw();
    this._emitChange();
  };

  RouteDrawer.prototype.isEmpty = function () {
    return this.strokes.length === 0;
  };

  /**
   * Zwraca bounding box wszystkich punktow w 0..1 lub null gdy brak.
   * Uzywane do auto-dopasowania trasy (bez overflow) przy renderze.
   */
  RouteDrawer.prototype.getBounds = function () {
    var minX = 1, minY = 1, maxX = 0, maxY = 0, found = false;
    for (var s = 0; s < this.strokes.length; s++) {
      var stroke = this.strokes[s];
      for (var i = 0; i < stroke.length; i++) {
        found = true;
        var p = stroke[i];
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
    }
    if (!found) return null;
    return { minX: minX, minY: minY, maxX: maxX, maxY: maxY };
  };

  /**
   * Rysuje trase dopasowana (object-fit: contain) do prostokata docelowego
   * z zachowaniem proporcji i wycentrowaniem. Zapobiega overflow.
   */
  RouteDrawer.prototype.paintFitted = function (ctx, ox, oy, w, h, lineWidth) {
    var b = this.getBounds();
    if (!b) return;

    var bw = b.maxX - b.minX || 0.0001;
    var bh = b.maxY - b.minY || 0.0001;

    // skala tak, by trasa zmiescila sie w (w, h) z zachowaniem proporcji
    var scale = Math.min(w / bw, h / bh);
    var drawW = bw * scale;
    var drawH = bh * scale;
    var offX = ox + (w - drawW) / 2;
    var offY = oy + (h - drawH) / 2;

    var mapped = [];
    for (var s = 0; s < this.strokes.length; s++) {
      var stroke = this.strokes[s];
      var pts = [];
      for (var i = 0; i < stroke.length; i++) {
        pts.push({
          px: offX + (stroke[i].x - b.minX) * scale,
          py: offY + (stroke[i].y - b.minY) * scale,
        });
      }
      mapped.push(pts);
    }
    this._paintUnified(ctx, mapped, lineWidth);
  };

  global.RouteDrawer = RouteDrawer;
})(window);
