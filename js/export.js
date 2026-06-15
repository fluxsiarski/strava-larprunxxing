/**
 * exportPng - komponuje finalny obraz 1080x1920 z PRZEZROCZYSTYM tlem
 * i wywoluje pobranie pliku PNG. Uklad 1:1 jak ekran "Share" w Stravie:
 *
 *   Distance        (label + duza wartosc)
 *   Pace            (label + duza wartosc)
 *   Time            (label + duza wartosc)
 *   [trasa]
 *   STRAVA          (logo)
 *
 * Caly blok jest wycentrowany pionowo w dolnej polowie kadru, tekst bialy
 * z delikatnym cieniem (czytelny na dowolnym zdjeciu).
 */
(function (global) {
  "use strict";

  var W = 1080;
  var H = 1920;
  var WHITE = "#FFFFFF";

  function applyShadow(ctx) {
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 5;
  }

  function clearShadow(ctx) {
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }

  /**
   * @param {RouteDrawer} drawer
   * @param {{distance:string, time:string, pace:string}} stats
   * @param {HTMLImageElement} logoImg - zaladowane logo STRAVA (SVG -> img)
   */
  function exportPng(drawer, stats, logoImg) {
    var canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, W, H);

    // kolejnosc jak w Stravie: Distance, Pace, Time
    var rows = [
      { label: "Distance", value: stats.distance },
      { label: "Pace", value: stats.pace },
      { label: "Time", value: stats.time },
    ];

    var cx = W / 2;
    var y = H * 0.16; // start bloku statystyk (jak na ekranie Share)

    ctx.textAlign = "center";
    applyShadow(ctx);

    var labelFont = "500 44px 'Georama', 'Helvetica Neue', Arial, sans-serif";
    var valueFont = "500 116px 'Georama', 'Helvetica Neue', Arial, sans-serif";

    // os szerokosci (wdth) - "expanded" rozciaga litery na boki jak w Stravie.
    // Wspierane przez ctx.fontStretch w nowoczesnych przegladarkach.
    var supportsStretch = "fontStretch" in ctx;

    for (var i = 0; i < rows.length; i++) {
      if (supportsStretch) ctx.fontStretch = "expanded";

      // label
      ctx.fillStyle = WHITE;
      ctx.font = labelFont;
      ctx.textBaseline = "alphabetic";
      ctx.fillText(rows[i].label, cx, y);

      // wartosc
      ctx.font = valueFont;
      ctx.textBaseline = "top";
      ctx.fillText(rows[i].value, cx, y + 22);

      y += 235; // odstep miedzy blokami statystyk
    }

    // --- Trasa ---
    clearShadow(ctx);
    var routeTop = y + 40;
    var routeH = 300;
    var padX = 240;
    ctx.save();
    applyShadow(ctx);
    drawer.paintFitted(ctx, padX, routeTop, W - padX * 2, routeH, 14);
    ctx.restore();

    // --- Logo STRAVA ---
    if (logoImg && logoImg.complete && logoImg.naturalWidth) {
      var logoW = 380;
      var logoH = logoW * (logoImg.naturalHeight / logoImg.naturalWidth);
      var logoY = routeTop + routeH + 110;
      ctx.save();
      applyShadow(ctx);
      ctx.drawImage(logoImg, cx - logoW / 2, logoY, logoW, logoH);
      ctx.restore();
    }

    // pobranie
    canvas.toBlob(function (blob) {
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "fake-run.png";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1000);
    }, "image/png");
  }

  global.exportPng = exportPng;
})(window);
