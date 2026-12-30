(function () {
  "use strict";

  var DATA_URL = "data/sightings.json";
  var CATEGORIES = ["UFO/UAP", "Paranormal", "Cryptid", "Fireball"];
  var FIREBALL_RE = /\b(fireballs?|meteors?|bolides?)\b/i;
  var IMAGE_RE = /\.(jpe?g|png|gif|webp|avif|bmp)(\?|#|$)/i;

  var map;
  var markersById = {};
  var records = [];
  var activeId = null;
  var selectedCategories = {
    "UFO/UAP": true,
    Paranormal: true,
    Cryptid: true,
    Fireball: true
  };

  var selectedTags = new Set();

  var els = {
    tagFilter: document.getElementById("tag-filter"),
    tagToggle: document.getElementById("tag-toggle"),
    tagPanel: document.getElementById("tag-panel"),
    tagDone: document.getElementById("tag-done"),
    tagOptions: document.getElementById("tag-options"),
    map: document.getElementById("map"),
    meta: document.getElementById("archive-meta"),
    count: document.getElementById("shown-count"),
    from: document.getElementById("date-from"),
    to: document.getElementById("date-to"),
    reset: document.getElementById("reset-filters"),
    empty: document.getElementById("empty-state"),
    error: document.getElementById("load-error"),
    detail: document.getElementById("detail"),
    detailId: document.getElementById("detail-id"),
    detailBody: document.getElementById("detail-body"),
    close: document.getElementById("detail-close"),
    chooser: document.getElementById("chooser"),
    chooserList: document.getElementById("chooser-list"),
    chooserClose: document.getElementById("chooser-close")
  };

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(url) {
    if (!url) return "";
    try {
      var parsed = new URL(String(url), window.location.href);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.href;
      }
    } catch (err) {
      return "";
    }
    return "";
  }

  function looksLikeImage(url) {
    if (!url) return false;
    if (IMAGE_RE.test(url)) return true;
    if (/substackcdn\.com\/image\//i.test(url)) return true;
    if (/pbs\.twimg\.com\/.+/i.test(url) && /\/img\//i.test(url)) return true;
    return false;
  }

  function normalizeCategory(value) {
    var raw = String(value || "").trim();
    var lower = raw.toLowerCase();
    if (lower === "ufo/uap" || lower === "ufo" || lower === "uap") return "UFO/UAP";
    if (lower === "paranormal") return "Paranormal";
    if (lower === "cryptid") return "Cryptid";
    if (lower === "fireball") return "Fireball";
    return raw || "UFO/UAP";
  }

  function displayCategory(sighting) {
    var category = normalizeCategory(sighting.category);
    if (category === "Fireball") return "Fireball";
    var text = String(sighting.title || "") + " " + String(sighting.description || "");
    // Current fireball reports are filed as UFO/UAP. Leave Cryptid/Paranormal
    // records alone when a witness only mentions watching meteors.
    if (category === "UFO/UAP" && FIREBALL_RE.test(text)) return "Fireball";
    return category;
  }

  function isUnknownDate(dateStr) {
    var s = String(dateStr || "").trim().toLowerCase();
    return !s || s === "unknown" || s === "n/a" || s === "na" || s === "none";
  }

  function incidentPoint(dateStr) {
    var s = String(dateStr || "").trim();
    if (isUnknownDate(s)) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      return { point: s, precision: "day", raw: s };
    }
    if (/^\d{4}-\d{2}$/.test(s)) {
      var month = Number(s.split("-")[1]);
      if (month >= 1 && month <= 12) {
        return { point: s + "-01", precision: "month", raw: s };
      }
    }
    if (/^\d{4}$/.test(s)) {
      return { point: s + "-01-01", precision: "year", raw: s };
    }
    return null;
  }

  function formatDate(dateStr) {
    var s = String(dateStr || "").trim();
    if (isUnknownDate(s)) return "Unknown";
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      var d = new Date(s + "T00:00:00Z");
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "UTC"
        });
      }
    }
    if (/^\d{4}-\d{2}$/.test(s)) {
      var monthDate = new Date(s + "-01T00:00:00Z");
      if (!isNaN(monthDate.getTime())) {
        return monthDate.toLocaleDateString("en-GB", {
          month: "long",
          year: "numeric",
          timeZone: "UTC"
        });
      }
    }
    return s;
  }

  function categoryClass(category) {
    if (category === "Paranormal") return "paranormal";
    if (category === "Cryptid") return "cryptid";
    if (category === "Fireball") return "fireball";
    return "ufo";
  }

  function normalizeMedia(item) {
    if (typeof item === "string") {
      var url = safeUrl(item);
      return {
        url: url,
        type: looksLikeImage(item) ? "photo" : "link",
        label: item
      };
    }
    if (item && typeof item === "object") {
      var mediaUrl = safeUrl(item.url);
      var type = String(item.type || "").toLowerCase();
      if (!type) type = looksLikeImage(item.url) ? "photo" : "link";
      if (type === "photo" && !looksLikeImage(item.url) && !/\.(jpe?g|png|gif|webp|avif|bmp)(\?|#|$)/i.test(item.url || "")) {
        // Keep declared photos as images only when the URL itself looks like an image.
        if (!looksLikeImage(item.url)) type = "link";
      }
      return {
        url: mediaUrl,
        type: type,
        label: item.label || item.url || "Media"
      };
    }
    return null;
  }

  function pinIcon(category, active) {
    var kind = categoryClass(category);
    return L.divIcon({
      className: "pin pin-" + kind + (active ? " is-active" : ""),
      html: '<span class="pin-dot"></span>',
      iconSize: [48, 48],
      iconAnchor: [24, 24]
    });
  }

  function normalizeTags(value) {
    var list = Array.isArray(value) ? value : (typeof value === "string" ? value.split(";") : []);
    var result = [];
    list.forEach(function (tag) {
      if (typeof tag !== "string") return;
      tag = tag.trim();
      if (tag && result.indexOf(tag) === -1) result.push(tag);
    });
    return result;
  }

  function renderTagFilters() {
    var counts = new Map();
    records.forEach(function (record) {
      record.tags.forEach(function (tag) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      });
    });
    var tags = Array.from(counts.keys()).sort(function (a, b) {
      return (counts.get(b) - counts.get(a)) || a.localeCompare(b);
    });
    els.tagFilter.hidden = tags.length === 0;
    var html = '<button type="button" class="tag-chip" data-tag-all aria-pressed="true">All (' + records.length + ")</button>";
    tags.forEach(function (tag) {
      html += '<button type="button" class="tag-chip" data-filter-tag="' + escapeHtml(tag) +
        '" aria-pressed="false">' + escapeHtml(tag) + " (" + counts.get(tag) + ")</button>";
    });
    els.tagOptions.innerHTML = html;
    syncTagFilters();
  }

  function syncTagFilters() {
    els.tagOptions.querySelectorAll(".tag-chip").forEach(function (button) {
      var on = button.hasAttribute("data-tag-all")
        ? selectedTags.size === 0
        : selectedTags.has(button.getAttribute("data-filter-tag"));
      button.classList.toggle("is-on", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var chosen = Array.from(selectedTags);
    els.tagToggle.textContent = "Tags: " + (!chosen.length ? "All" : chosen.length === 1 ? chosen[0] : chosen.length + " selected") + " ▾";
    els.tagToggle.classList.toggle("is-on", chosen.length > 0);
  }

  function setTagPanel(open) {
    els.tagPanel.hidden = !open;
    els.tagToggle.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function currentFilters() {
    return {
      from: els.from.value || "",
      to: els.to.value || "",
      categories: selectedCategories
    };
  }

  function matchesFilters(record, filters) {
    if (!filters.categories[record.displayCategory]) return false;
    if (selectedTags.size && !(record.tags || []).some(function (tag) { return selectedTags.has(tag); })) return false;
    var point = record.datePoint;
    if (!point) return !filters.from && !filters.to;
    if (filters.from && point.point < filters.from) return false;
    if (filters.to && point.point > filters.to) return false;
    return true;
  }

  function visibleRecords() {
    var filters = currentFilters();
    return records.filter(function (record) {
      return matchesFilters(record, filters);
    });
  }

  function fitVisible(visible) {
    map.invalidateSize();
    if (!visible.length) return;
    if (visible.length === 1) {
      map.setView([visible[0].lat, visible[0].lng], 7, { animate: false });
      return;
    }
    var bounds = L.latLngBounds(visible.map(function (record) {
      return [record.lat, record.lng];
    }));
    map.fitBounds(bounds.pad(0.18), { animate: false, maxZoom: 6 });
  }

  function updateCount(visible) {
    var n = visible.length;
    els.count.textContent = n + " shown";
    els.empty.hidden = n !== 0;
  }

  function applyFilters(shouldFit) {
    var visible = visibleRecords();
    var visibleIds = {};
    visible.forEach(function (record) {
      visibleIds[record.id] = true;
    });

    records.forEach(function (record) {
      var marker = markersById[record.id];
      if (!marker) return;
      if (visibleIds[record.id]) {
        if (!map.hasLayer(marker)) marker.addTo(map);
      } else if (map.hasLayer(marker)) {
        map.removeLayer(marker);
      }
    });

    if (activeId && !visibleIds[activeId]) closeDetail();
    hideChooser();
    updateCount(visible);
    if (shouldFit) fitVisible(visible);
  }

  function renderMedia(media) {
    var items = (media || []).map(normalizeMedia).filter(function (item) {
      return item && item.url;
    });
    if (!items.length) {
      return '<p class="coord-note">No photos or video attached to this record.</p>';
    }
    return '<div class="media-block">' + items.map(function (item) {
      if (item.type === "photo" || item.type === "image") {
        return (
          '<a href="' + escapeHtml(item.url) + '" target="_blank" rel="noopener noreferrer">' +
            '<img src="' + escapeHtml(item.url) + '" alt="' + escapeHtml(item.label) + '" loading="lazy" referrerpolicy="no-referrer">' +
          "</a>"
        );
      }
      var kind = item.type === "video" ? "Video" : "Media";
      return (
        '<a class="media-link" href="' + escapeHtml(item.url) + '" target="_blank" rel="noopener noreferrer">' +
          escapeHtml(kind + ": " + item.label) +
        "</a>"
      );
    }).join("") + "</div>";
  }

  function renderSources(sources) {
    var list = (sources || []).filter(function (source) {
      return source && safeUrl(source.url);
    });
    if (!list.length) return "<p>No source links recorded.</p>";
    return '<ul class="source-list">' + list.map(function (source) {
      var url = safeUrl(source.url);
      return (
        "<li><a href=\"" + escapeHtml(url) + "\" target=\"_blank\" rel=\"noopener noreferrer\">" +
          escapeHtml(source.label || url) +
        "</a></li>"
      );
    }).join("") + "</ul>";
  }

  function openDetail(record) {
    activeId = record.id;
    records.forEach(function (item) {
      var marker = markersById[item.id];
      if (marker) marker.setIcon(pinIcon(item.displayCategory, item.id === activeId));
    });

    els.detailId.textContent = record.id;
    els.detailBody.innerHTML =
      "<h2 id=\"detail-title\">" + escapeHtml(record.title) + "</h2>" +
      ((record.tags || []).length
        ? '<div class="detail-tags" role="group" aria-label="Sighting tags">' + record.tags.map(function (tag) {
            return '<button type="button" class="tag-chip" data-detail-tag="' + escapeHtml(tag) +
              '" aria-label="Show sightings tagged ' + escapeHtml(tag) + '">' + escapeHtml(tag) + "</button>";
          }).join("") + "</div>"
        : "") +
      renderMedia(record.media) +
      '<dl class="meta-grid">' +
        "<div><dt>Location</dt><dd>" + escapeHtml(record.location || "Not recorded") + "</dd></div>" +
        "<div><dt>Category</dt><dd>" + escapeHtml(record.displayCategory) + "</dd></div>" +
        "<div><dt>Incident date</dt><dd>" + escapeHtml(formatDate(record.date)) + "</dd></div>" +
        "<div><dt>Report date</dt><dd>" + escapeHtml(record.report_date ? formatDate(record.report_date) : "Not recorded") + "</dd></div>" +
      "</dl>" +
      (record.dateUnknown
        ? '<p class="date-note">Incident date is unknown. This pin stays on the map until a date range is set.</p>'
        : "") +
      (record.datePoint && record.datePoint.precision !== "day"
        ? '<p class="date-note">Only a partial incident date is recorded. The date filter treats it as ' + escapeHtml(record.datePoint.point) + ", the start of that period.</p>"
        : "") +
      (record.coordinate_note
        ? '<p class="coord-note">' + escapeHtml(record.coordinate_note) + "</p>"
        : "") +
      '<div class="compare">' +
        '<section class="raw-col">' +
          "<h3>Raw report</h3>" +
          "<p>" + escapeHtml(record.description || "No witness report recorded.") + "</p>" +
          renderSources(record.sources) +
        "</section>" +
        '<section class="explain-col">' +
          "<h3>Official / AI explanation</h3>" +
          '<p class="status-label">' + escapeHtml(record.verification_status || "No label") + "</p>" +
          "<p>" + escapeHtml(record.verification_notes || "No explanation notes recorded.") + "</p>" +
        "</section>" +
      "</div>" +
      (record.correlation_notes
        ? '<div class="notes"><h3>Correlation notes</h3><p>' + escapeHtml(record.correlation_notes) + "</p></div>"
        : "");

    els.detail.hidden = false;
    els.detailBody.scrollTop = 0;
    els.detailBody.querySelectorAll("img").forEach(function (img) {
      img.addEventListener("error", function () {
        var link = document.createElement("a");
        link.className = "media-link";
        link.href = img.currentSrc || img.src;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Photo: " + (img.alt || img.src);
        if (img.parentElement) img.parentElement.replaceWith(link);
      });
    });
    map.panTo([record.lat, record.lng], { animate: false });
  }

  function nearbyVisible(record) {
    var origin = map.latLngToContainerPoint([record.lat, record.lng]);
    return visibleRecords().filter(function (other) {
      var point = map.latLngToContainerPoint([other.lat, other.lng]);
      return origin.distanceTo(point) <= 36;
    });
  }

  function hideChooser() {
    if (els.chooser) els.chooser.hidden = true;
  }

  function showChooser(group) {
    closeDetail();
    els.chooserList.innerHTML = group.map(function (record) {
      return (
        '<button type="button" class="chooser-item" data-id="' + escapeHtml(record.id) + '">' +
          "<strong>" + escapeHtml(record.id) + "</strong> " +
          escapeHtml(record.title) +
          "<span>" + escapeHtml(record.displayCategory) + " · " + escapeHtml(formatDate(record.date)) + "</span>" +
        "</button>"
      );
    }).join("");
    els.chooser.hidden = false;
  }

  function openNearbyOrDetail(record) {
    var group = nearbyVisible(record);
    if (group.length > 1) {
      showChooser(group);
      return;
    }
    hideChooser();
    openDetail(record);
  }

  function closeDetail() {
    activeId = null;
    els.detail.hidden = true;
    els.detailBody.innerHTML = "";
    records.forEach(function (item) {
      var marker = markersById[item.id];
      if (marker) marker.setIcon(pinIcon(item.displayCategory, false));
    });
  }

  function addMarkers() {
    records.forEach(function (record) {
      var marker = L.marker([record.lat, record.lng], {
        icon: pinIcon(record.displayCategory, false),
        keyboard: true,
        title: record.title,
        riseOnHover: false
      });
      marker.on("click", function () {
        openNearbyOrDetail(record);
      });
      marker.addTo(map);
      markersById[record.id] = marker;
    });
  }

  function bindUi() {
    document.querySelectorAll("[data-category]").forEach(function (button) {
      button.addEventListener("click", function () {
        var category = button.getAttribute("data-category");
        selectedCategories[category] = !selectedCategories[category];
        button.classList.toggle("is-on", selectedCategories[category]);
        button.setAttribute("aria-pressed", selectedCategories[category] ? "true" : "false");
        applyFilters(true);
      });
    });

    els.tagOptions.addEventListener("click", function (event) {
      var button = event.target.closest(".tag-chip");
      if (!button) return;
      if (button.hasAttribute("data-tag-all")) {
        selectedTags.clear();
      } else {
        var tag = button.getAttribute("data-filter-tag");
        if (selectedTags.has(tag)) selectedTags.delete(tag);
        else selectedTags.add(tag);
      }
      syncTagFilters();
      applyFilters(true);
    });
    els.detailBody.addEventListener("click", function (event) {
      var button = event.target.closest("[data-detail-tag]");
      if (!button) return;
      var tag = button.getAttribute("data-detail-tag");
      selectedTags.clear();
      selectedTags.add(tag);
      closeDetail();
      syncTagFilters();
      applyFilters(true);
    });

    els.tagToggle.addEventListener("click", function () {
      setTagPanel(els.tagPanel.hidden);
    });
    els.tagDone.addEventListener("click", function () {
      setTagPanel(false);
      els.tagToggle.focus();
    });

    els.from.addEventListener("change", function () { applyFilters(true); });
    els.to.addEventListener("change", function () { applyFilters(true); });
    els.reset.addEventListener("click", function () {
      CATEGORIES.forEach(function (category) {
        selectedCategories[category] = true;
      });
      document.querySelectorAll("[data-category]").forEach(function (button) {
        button.classList.add("is-on");
        button.setAttribute("aria-pressed", "true");
      });
      els.from.value = "";
      els.to.value = "";
      selectedTags.clear();
      syncTagFilters();
      setTagPanel(false);
      applyFilters(true);
    });
    els.close.addEventListener("click", closeDetail);
    els.chooserClose.addEventListener("click", hideChooser);
    els.chooserList.addEventListener("click", function (event) {
      var button = event.target.closest(".chooser-item");
      if (!button) return;
      var id = button.getAttribute("data-id");
      var record = records.find(function (item) { return item.id === id; });
      hideChooser();
      if (record) openDetail(record);
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        hideChooser();
        setTagPanel(false);
        closeDetail();
      }
    });
  }

  function initMap() {
    map = L.map(els.map, {
      zoomControl: true,
      attributionControl: true
    }).setView([20, 0], 2);

    window.addEventListener("resize", function () {
      map.invalidateSize();
    });

    L.tileLayer("https://tile.openstreetmap.de/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
  }

  function prepareRecords(payload) {
    var list = Array.isArray(payload) ? payload : (payload && payload.sightings) || [];
    return list.map(function (sighting) {
      var lat = Number(sighting.lat);
      var lng = Number(sighting.lng);
      if (!isFinite(lat) || !isFinite(lng)) return null;
      return {
        id: sighting.id || "",
        title: sighting.title || "Untitled sighting",
        category: sighting.category || "",
        displayCategory: displayCategory(sighting),
        tags: normalizeTags(sighting.tags),
        date: sighting.date || "",
        report_date: sighting.report_date || "",
        dateUnknown: isUnknownDate(sighting.date),
        datePoint: incidentPoint(sighting.date),
        location: sighting.location || "",
        lat: lat,
        lng: lng,
        coordinate_note: sighting.coordinate_note || "",
        description: sighting.description || "",
        correlation_notes: sighting.correlation_notes || "",
        sources: sighting.sources || [],
        media: sighting.media || [],
        verification_status: sighting.verification_status || "",
        verification_notes: sighting.verification_notes || ""
      };
    }).filter(Boolean);
  }

  function showError(message) {
    els.error.hidden = false;
    els.error.textContent = message;
    els.meta.textContent = "Could not load sightings";
  }

  bindUi();
  initMap();

  fetch(DATA_URL, { cache: "no-cache" })
    .then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    })
    .then(function (payload) {
      records = prepareRecords(payload);
      var title = payload && payload.title ? payload.title : "Sightings archive";
      var generated = payload && payload.generated ? " · updated " + payload.generated : "";
      els.meta.textContent = title + generated + " · " + records.length + " records";
      addMarkers();
      renderTagFilters();
      map.invalidateSize();
      applyFilters(true);
      setTimeout(function () {
        map.invalidateSize();
        applyFilters(true);
      }, 80);
    })
    .catch(function () {
      showError("Could not load data/sightings.json. Serve this folder over HTTP and keep the JSON file next to the site.");
    });
})();
