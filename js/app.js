/**
 * app.js - spina cala aplikacje:
 *  - przelicza tempo z dystansu i czasu,
 *  - aktualizuje podglad na zywo,
 *  - obsluguje przyciski (cofnij / wyczysc / pobierz).
 */
(function () {
  "use strict";

  var distanceInput = document.getElementById("distance");
  var timeInput = document.getElementById("time");
  var paceInput = document.getElementById("pace");

  var pDistance = document.getElementById("p-distance");
  var pTime = document.getElementById("p-time");
  var pPace = document.getElementById("p-pace");

  var drawCanvas = document.getElementById("draw-canvas");
  var routePreview = document.getElementById("route-preview");
  var undoBtn = document.getElementById("undo-btn");
  var clearBtn = document.getElementById("clear-btn");
  var exportBtn = document.getElementById("export-btn");

  var drawer = new RouteDrawer(drawCanvas);

  // preload logo do uzycia w eksporcie (rysowane na canvasie)
  var logoImg = new Image();
  logoImg.src = "assets/strava-logo.svg";

  /**
   * Auto-format wpisywanego czasu: uzytkownik podaje tylko cyfry, a dwukropki
   * wstawiaja sie same od prawej (HH:MM:SS). Np. "71212" -> "7:12:12".
   * Bierzemy max 6 ostatnich cyfr i grupujemy po 2 od prawej strony.
   */
  function autoFormatTime(raw) {
    var digits = String(raw).replace(/\D/g, "");
    if (digits.length > 6) digits = digits.slice(-6); // max HHMMSS
    if (digits.length === 0) return "";

    // grupuj po 2 od prawej: [ss], [mm], [hh]
    var groups = [];
    for (var i = digits.length; i > 0; i -= 2) {
      groups.unshift(digits.slice(Math.max(0, i - 2), i));
    }
    return groups.join(":");
  }

  /** Uzupelnia do pelnego HH:MM:SS z zerami (np. "7:5" -> "00:07:05"). */
  function padFullTime(raw) {
    var total = parseTimeToSeconds(autoFormatTime(raw));
    if (!total) return "";
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    var pad = function (n) {
      return n < 10 ? "0" + n : "" + n;
    };
    return pad(h) + ":" + pad(m) + ":" + pad(s);
  }

  /** "01:07:12" lub "7:12" -> sekundy. Zwraca 0 dla niepoprawnych. */
  function parseTimeToSeconds(str) {
    if (!str) return 0;
    var parts = String(str).split(":").map(function (p) {
      return parseInt(p, 10) || 0;
    });
    var h = 0, m = 0, s = 0;
    if (parts.length === 3) {
      h = parts[0]; m = parts[1]; s = parts[2];
    } else if (parts.length === 2) {
      m = parts[0]; s = parts[1];
    } else if (parts.length === 1) {
      s = parts[0];
    }
    return h * 3600 + m * 60 + s;
  }

  /** Format czasu w stylu Strava: "23m 46s", "1h 07m", "45s". */
  function formatTimeDisplay(str) {
    var total = parseTimeToSeconds(str);
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    var pad = function (n) {
      return n < 10 ? "0" + n : "" + n;
    };
    if (h > 0) return h + "h " + pad(m) + "m";
    if (m > 0) return m + "m " + pad(s) + "s";
    return s + "s";
  }

  /** Tempo = czas / dystans, format m:ss /km. */
  function computePace(distanceKm, timeSeconds) {
    if (!distanceKm || distanceKm <= 0 || !timeSeconds) return "-:-- /km";
    var secPerKm = timeSeconds / distanceKm;
    var m = Math.floor(secPerKm / 60);
    var s = Math.round(secPerKm % 60);
    if (s === 60) {
      m += 1;
      s = 0;
    }
    var pad = s < 10 ? "0" + s : "" + s;
    return m + ":" + pad + " /km";
  }

  /** Przyjmuje dystans z przecinkiem LUB kropka (np. "12,5" / "12.5"). */
  function parseDistance(raw) {
    if (!raw) return 0;
    var normalized = String(raw).replace(",", ".");
    return parseFloat(normalized) || 0;
  }

  /**
   * Czysci wpisywany dystans: zostawia cyfry i jeden separator (kropka),
   * przecinek zamienia na kropke. Pozwala wpisac przecinek tez na telefonie.
   */
  function sanitizeDistanceInput(raw) {
    var v = String(raw).replace(",", ".").replace(/[^0-9.]/g, "");
    var firstDot = v.indexOf(".");
    if (firstDot !== -1) {
      // usun kolejne kropki
      v = v.slice(0, firstDot + 1) + v.slice(firstDot + 1).replace(/\./g, "");
    }
    return v;
  }

  function formatDistance(distanceKm) {
    if (!distanceKm || distanceKm <= 0) return "0.00 km";
    return distanceKm.toFixed(2) + " km";
  }

  function update() {
    var distanceKm = parseDistance(distanceInput.value);
    var timeSeconds = parseTimeToSeconds(timeInput.value);

    var paceStr = computePace(distanceKm, timeSeconds);
    var distStr = formatDistance(distanceKm);
    var timeStr = formatTimeDisplay(timeInput.value);

    paceInput.value = paceStr;

    pDistance.textContent = distStr;
    pTime.textContent = timeStr;
    pPace.textContent = paceStr;
  }

  /** Odswieza podglad trasy na karcie (object-fit: contain). */
  function updateRoutePreview() {
    var ctx = routePreview.getContext("2d");
    ctx.clearRect(0, 0, routePreview.width, routePreview.height);
    var pad = 16;
    drawer.paintFitted(
      ctx,
      pad,
      pad,
      routePreview.width - pad * 2,
      routePreview.height - pad * 2,
      7
    );
  }

  // dystans: pozwol na przecinek i kropke (zamieniany na kropke), tylko 1 separator
  distanceInput.addEventListener("input", function () {
    var caretFromEnd = distanceInput.value.length - distanceInput.selectionStart;
    distanceInput.value = sanitizeDistanceInput(distanceInput.value);
    // przywroc pozycje kursora (przyblizenie) zeby nie skakal na koniec
    var pos = Math.max(0, distanceInput.value.length - caretFromEnd);
    try {
      distanceInput.setSelectionRange(pos, pos);
    } catch (e) {
      /* niektore przegladarki nie pozwalaja na text inputs - ignoruj */
    }
    update();
  });

  // czas: auto-wstawianie dwukropkow przy pisaniu (dziala na PC i telefonie)
  timeInput.addEventListener("input", function () {
    timeInput.value = autoFormatTime(timeInput.value);
    update();
  });

  // po wyjsciu z pola uzupelnij do schludnego HH:MM:SS z zerami
  timeInput.addEventListener("blur", function () {
    var padded = padFullTime(timeInput.value);
    if (padded) timeInput.value = padded;
    update();
  });

  // odswiez podglad trasy gdy rysunek sie zmieni
  drawer.onChange = updateRoutePreview;

  undoBtn.addEventListener("click", function () {
    drawer.undo();
  });

  clearBtn.addEventListener("click", function () {
    drawer.clear();
  });

  function doExport() {
    exportPng(
      drawer,
      {
        distance: pDistance.textContent,
        time: pTime.textContent,
        pace: pPace.textContent,
      },
      logoImg
    );
  }

  exportBtn.addEventListener("click", function () {
    if (drawer.isEmpty()) {
      var ok = confirm("You haven't drawn a route. Download anyway?");
      if (!ok) return;
    }
    // upewnij sie, ze fonty sa zaladowane zanim renderujemy na canvasie
    if (document.fonts && document.fonts.load) {
      Promise.all([
        document.fonts.load("500 116px Georama"),
        document.fonts.load("500 44px Georama"),
      ])
        .then(function () {
          return document.fonts.ready;
        })
        .then(doExport)
        .catch(doExport);
    } else {
      doExport();
    }
  });

  // start
  update();
  updateRoutePreview();
})();
