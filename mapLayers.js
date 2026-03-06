/* ═══════════════════════════════════════════════════════════
   OWL SOCIETY — MAP LAYERS MODULE
   Manages all Leaflet map layers, markers, and clustering
   ═══════════════════════════════════════════════════════════ */

class MapLayerManager {
  constructor(map) {
    this.map = map;
    this.layers = {};
    this.heatLayer = null;
    this.activeEvents = {};
    this.heatmapEnabled = false;

    this.config = {
      earthquakes: {
        color: '#ffbe0b',
        glowColor: 'rgba(255,190,11,',
        clusterColor: '#ffbe0b',
        zIndex: 650,
        enabled: true,
      },
      wildfires: {
        color: '#ff6b00',
        glowColor: 'rgba(255,107,0,',
        clusterColor: '#ff6b00',
        zIndex: 640,
        enabled: true,
      },
      flights: {
        color: '#00f5ff',
        glowColor: 'rgba(0,245,255,',
        clusterColor: '#00f5ff',
        zIndex: 660,
        enabled: true,
      },
      storms: {
        color: '#bf5fff',
        glowColor: 'rgba(191,95,255,',
        clusterColor: '#bf5fff',
        zIndex: 670,
        enabled: true,
      },
      ships: {
        color: '#39ff14',
        glowColor: 'rgba(57,255,20,',
        clusterColor: '#39ff14',
        zIndex: 630,
        enabled: true,
      },
    };

    this._initLayers();
  }

  // ── Initialize layer groups ──────────────────────────────
  _initLayers() {
    Object.keys(this.config).forEach(layerName => {
      const cfg = this.config[layerName];

      const cluster = L.markerClusterGroup({
        maxClusterRadius: layerName === 'flights' ? 40 : 60,
        spiderfyOnMaxZoom: true,
        showCoverageOnHover: false,
        zoomToBoundsOnClick: true,
        disableClusteringAtZoom: layerName === 'flights' ? 5 : 7,
        iconCreateFunction: (cluster) => {
          const count = cluster.getChildCount();
          return L.divIcon({
            className: '',
            html: `<div style="
              width: 36px; height: 36px;
              background: ${cfg.glowColor}0.2);
              border: 1.5px solid ${cfg.color};
              border-radius: 50%;
              display: flex; align-items: center; justify-content: center;
              font-family: 'JetBrains Mono', monospace;
              font-size: ${count > 99 ? '9px' : '11px'};
              font-weight: 600;
              color: ${cfg.color};
              box-shadow: 0 0 12px ${cfg.glowColor}0.4), 0 0 24px ${cfg.glowColor}0.1);
            ">${count > 999 ? '999+' : count}</div>`,
            iconSize: [36, 36],
            iconAnchor: [18, 18],
          });
        }
      });

      this.layers[layerName] = cluster;
      this.map.addLayer(cluster);
    });
  }

  // ── Render Earthquakes ───────────────────────────────────
  renderEarthquakes(earthquakes) {
    this.layers.earthquakes.clearLayers();
    this.activeEvents.earthquakes = earthquakes;

    earthquakes.forEach(eq => {
      const size = Math.max(10, Math.min(36, eq.magnitude * 5));
      const color = this._severityColor(eq.severity);
      const pulseSize = size + 8;

      const icon = L.divIcon({
        className: '',
        html: `
          <div style="position:relative; width:${size}px; height:${size}px;">
            <div style="
              position:absolute; inset:0; border-radius:50%;
              background:${color}33;
              border: 1.5px solid ${color};
              box-shadow: 0 0 ${size/2}px ${color}88;
              display:flex; align-items:center; justify-content:center;
              font-size:${Math.max(7, size/4)}px; font-weight:700;
              color:${color}; font-family:'JetBrains Mono',monospace;
            ">${eq.magnitude ? eq.magnitude.toFixed(1) : '?'}</div>
            <div style="
              position:absolute; inset:-${(pulseSize-size)/2}px; border-radius:50%;
              border: 1px solid ${color};
              animation: markerPulse 2s ease-out infinite;
              pointer-events:none;
            "></div>
          </div>`,
        iconSize: [size, size],
        iconAnchor: [size/2, size/2],
      });

      const marker = L.marker([eq.lat, eq.lng], { icon, zIndexOffset: this.config.earthquakes.zIndex });

      marker.bindPopup(this._buildPopup(eq, {
        'MAGNITUDE': `M${eq.magnitude?.toFixed(1) || '?'}`,
        'DEPTH': `${eq.depth?.toFixed(1) || '?'} km`,
        'LOCATION': eq.place || 'Unknown',
        'TIME': this._formatTime(eq.time),
      }), { className: 'owl-popup-wrapper', maxWidth: 300 });

      marker.on('click', () => this._openModal(eq));
      this.layers.earthquakes.addLayer(marker);
    });

    this._updateCount('earthquakes', earthquakes.length);
  }

  // ── Render Wildfires ─────────────────────────────────────
  renderWildfires(fires) {
    this.layers.wildfires.clearLayers();
    this.activeEvents.wildfires = fires;

    fires.forEach(fire => {
      const size = Math.max(10, Math.min(28, fire.frp / 40 + 10));
      const color = this._severityColor(fire.severity);

      const icon = L.divIcon({
        className: '',
        html: `
          <div style="position:relative; width:${size}px; height:${size}px;">
            <div style="
              position:absolute; inset:0;
              background: radial-gradient(circle, ${color}cc 0%, ${color}33 100%);
              border-radius: 50% 50% 50% 0;
              transform: rotate(-45deg);
              box-shadow: 0 0 ${size}px ${color}99;
            "></div>
            <div style="
              position:absolute; inset:-6px; border-radius:50%;
              border: 1px solid ${color}55;
              animation: markerPulse 1.5s ease-out infinite;
              pointer-events:none;
            "></div>
          </div>`,
        iconSize: [size, size],
        iconAnchor: [size/2, size/2],
      });

      const marker = L.marker([fire.lat, fire.lng], { icon, zIndexOffset: this.config.wildfires.zIndex });

      marker.bindPopup(this._buildPopup(fire, {
        'RADIATIVE PWR': `${fire.frp?.toFixed(0) || '?'} MW`,
        'BRIGHTNESS': `${fire.brightness?.toFixed(0) || '?'} K`,
        'REGION': fire.place || 'Unknown',
        'DETECTED': this._formatTime(fire.time),
      }), { className: 'owl-popup-wrapper', maxWidth: 300 });

      marker.on('click', () => this._openModal(fire));
      this.layers.wildfires.addLayer(marker);
    });

    this._updateCount('wildfires', fires.length);
  }

  // ── Render Flights ───────────────────────────────────────
  renderFlights(flights) {
    this.layers.flights.clearLayers();
    this.activeEvents.flights = flights;

    flights.forEach(flight => {
      const heading = flight.heading || 0;

      const icon = L.divIcon({
        className: '',
        html: `
          <div style="
            transform: rotate(${heading}deg);
            color: #00f5ff;
            font-size: 14px;
            text-shadow: 0 0 8px #00f5ff, 0 0 16px #00f5ff55;
            width: 16px; height: 16px;
            display:flex; align-items:center; justify-content:center;
          ">✈</div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });

      const marker = L.marker([flight.lat, flight.lng], {
        icon,
        zIndexOffset: this.config.flights.zIndex,
        title: flight.callsign,
      });

      marker.bindTooltip(flight.callsign || 'Unknown', {
        className: 'owl-tooltip',
        direction: 'top',
        offset: [0, -8],
      });

      marker.bindPopup(this._buildPopup(flight, {
        'CALLSIGN': flight.callsign || 'Unknown',
        'ALTITUDE': flight.altitude ? `${flight.altitude.toLocaleString()} m` : 'Unknown',
        'VELOCITY': flight.velocity ? `${flight.velocity} km/h` : 'Unknown',
        'COUNTRY': flight.country || 'Unknown',
      }), { className: 'owl-popup-wrapper', maxWidth: 280 });

      marker.on('click', () => this._openModal(flight));
      this.layers.flights.addLayer(marker);
    });

    this._updateCount('flights', flights.length);
  }

  // ── Render Storms ────────────────────────────────────────
  renderStorms(storms) {
    this.layers.storms.clearLayers();
    this.activeEvents.storms = storms;

    storms.forEach(storm => {
      const color = this._severityColor(storm.severity);
      const size = storm.severity === 'critical' ? 28 : storm.severity === 'high' ? 22 : 18;

      const icon = L.divIcon({
        className: '',
        html: `
          <div style="position:relative; width:${size}px; height:${size}px;">
            <div style="
              position:absolute; inset:0; border-radius:50%;
              background: ${color}22;
              border: 2px solid ${color};
              box-shadow: 0 0 ${size}px ${color}77;
              display:flex; align-items:center; justify-content:center;
              font-size: ${size * 0.5}px;
            ">${storm.severity === 'critical' ? '⚡' : '⬟'}</div>
            <div style="
              position:absolute; inset:-8px; border-radius:50%;
              border: 1px solid ${color}44;
              animation: markerPulse 2s ease-out infinite;
              pointer-events:none;
            "></div>
          </div>`,
        iconSize: [size, size],
        iconAnchor: [size/2, size/2],
      });

      const marker = L.marker([storm.lat, storm.lng], { icon, zIndexOffset: this.config.storms.zIndex });

      marker.bindPopup(this._buildPopup(storm, {
        'ALERT TYPE': storm.alertType || 'Weather Alert',
        'WIND SPEED': storm.windSpeed ? `${storm.windSpeed} km/h` : 'Unknown',
        'SEVERITY': storm.severity?.toUpperCase() || 'Unknown',
        'ISSUED': this._formatTime(storm.time),
      }), { className: 'owl-popup-wrapper', maxWidth: 300 });

      marker.on('click', () => this._openModal(storm));
      this.layers.storms.addLayer(marker);
    });

    this._updateCount('storms', storms.length);
  }

  // ── Render Ships ─────────────────────────────────────────
  renderShips(ships) {
    this.layers.ships.clearLayers();
    this.activeEvents.ships = ships;

    ships.forEach(ship => {
      const heading = ship.heading || 0;

      const icon = L.divIcon({
        className: '',
        html: `
          <div style="
            transform: rotate(${heading}deg);
            width:12px; height:12px;
            display:flex; align-items:center; justify-content:center;
          ">
            <div style="
              width:0; height:0;
              border-left: 5px solid transparent;
              border-right: 5px solid transparent;
              border-bottom: 12px solid #39ff14;
              filter: drop-shadow(0 0 4px #39ff1488);
            "></div>
          </div>`,
        iconSize: [12, 12],
        iconAnchor: [6, 6],
      });

      const marker = L.marker([ship.lat, ship.lng], { icon, zIndexOffset: this.config.ships.zIndex });

      marker.bindPopup(this._buildPopup(ship, {
        'TYPE': ship.shipType || 'Vessel',
        'MMSI': ship.mmsi || 'Unknown',
        'FLAG': ship.flag || 'Unknown',
        'SPEED': ship.speed ? `${ship.speed} kn` : 'Unknown',
      }), { className: 'owl-popup-wrapper', maxWidth: 280 });

      marker.on('click', () => this._openModal(ship));
      this.layers.ships.addLayer(marker);
    });

    this._updateCount('ships', ships.length);
  }

  // ── Heatmap ──────────────────────────────────────────────
  updateHeatmap(enabled) {
    this.heatmapEnabled = enabled;

    if (this.heatLayer) {
      this.map.removeLayer(this.heatLayer);
      this.heatLayer = null;
    }

    if (!enabled) return;

    // Collect all event coordinates with intensity
    const points = [];

    Object.values(this.activeEvents).forEach(events => {
      if (!events) return;
      events.forEach(e => {
        if (e.lat && e.lng) {
          const intensity = e.magnitude ? e.magnitude / 10 :
                           e.frp ? e.frp / 1000 :
                           e.severity === 'critical' ? 0.9 :
                           e.severity === 'high' ? 0.6 : 0.3;
          points.push([e.lat, e.lng, Math.min(1, intensity)]);
        }
      });
    });

    if (points.length > 0 && window.L && L.heatLayer) {
      this.heatLayer = L.heatLayer(points, {
        radius: 25,
        blur: 20,
        maxZoom: 8,
        max: 1,
        gradient: { 0.1: '#39ff14', 0.4: '#ffbe0b', 0.7: '#ff6b00', 1.0: '#ff006e' },
      });
      this.map.addLayer(this.heatLayer);
    }
  }

  // ── Toggle layer visibility ──────────────────────────────
  toggleLayer(layerName, enabled) {
    if (!this.layers[layerName]) return;
    this.config[layerName].enabled = enabled;

    if (enabled) {
      if (!this.map.hasLayer(this.layers[layerName])) {
        this.map.addLayer(this.layers[layerName]);
      }
    } else {
      if (this.map.hasLayer(this.layers[layerName])) {
        this.map.removeLayer(this.layers[layerName]);
      }
    }
  }

  // ── Filter by time ───────────────────────────────────────
  filterByTime(hoursBack) {
    const cutoff = Date.now() - (hoursBack * 3600000);
    Object.keys(this.activeEvents).forEach(layerName => {
      const events = this.activeEvents[layerName];
      if (!events) return;
      const filtered = events.filter(e => e.time && e.time.getTime() > cutoff);
      this[`render${layerName.charAt(0).toUpperCase() + layerName.slice(1)}`]?.(filtered);
    });
  }

  // ── All events as heatmap points ─────────────────────────
  getAllPoints() {
    const points = [];
    Object.values(this.activeEvents).forEach(events => {
      if (events) events.forEach(e => {
        if (e.lat && e.lng) points.push([e.lat, e.lng]);
      });
    });
    return points;
  }

  getTotalCount() {
    return Object.values(this.activeEvents)
      .reduce((sum, events) => sum + (events ? events.length : 0), 0);
  }

  // ── Popup builder ────────────────────────────────────────
  _buildPopup(event, fields) {
    const color = this.config[event.type]?.color || '#00f5ff';
    const typeLabels = {
      earthquake: 'SEISMIC EVENT',
      wildfire: 'ACTIVE WILDFIRE',
      flight: 'AIRCRAFT',
      storm: 'WEATHER ALERT',
      ship: 'VESSEL',
    };

    const fieldsHtml = Object.entries(fields).map(([k, v]) => `
      <div class="owl-popup-field">
        <span class="owl-popup-label">${k}</span>
        <span class="owl-popup-value">${v}</span>
      </div>`).join('');

    return `
      <div class="owl-popup">
        <div class="owl-popup-category" style="color:${color}">${typeLabels[event.type] || 'EVENT'}</div>
        <div class="owl-popup-title">${event.title}</div>
        <div class="owl-popup-grid">${fieldsHtml}</div>
        <a class="owl-popup-link" href="${event.url}" target="_blank" rel="noopener">VIEW DATA SOURCE →</a>
      </div>`;
  }

  // ── Modal ────────────────────────────────────────────────
  _openModal(event) {
    const modal = document.getElementById('eventModal');
    const color = this.config[event.type]?.color || '#00f5ff';
    const typeLabels = {
      earthquake: 'SEISMIC EVENT',
      wildfire: 'ACTIVE WILDFIRE',
      flight: 'AIRCRAFT TRACKING',
      storm: 'WEATHER ALERT',
      ship: 'VESSEL TRACKING',
    };

    document.getElementById('modalCategory').textContent = typeLabels[event.type] || 'EVENT';
    document.getElementById('modalCategory').style.color = color;
    document.getElementById('modalTitle').textContent = event.title;
    document.getElementById('modalMeta').textContent =
      `${event.lat?.toFixed(4)}°, ${event.lng?.toFixed(4)}° · ${this._formatTime(event.time)}`;

    const fields = this._getEventFields(event);
    document.getElementById('modalBody').innerHTML = Object.entries(fields).map(([k, v]) => `
      <div class="modal-field">
        <span class="modal-field-label">${k}</span>
        <span class="modal-field-value">${v}</span>
      </div>`).join('');

    const link = document.getElementById('modalLink');
    link.href = event.url || '#';
    link.style.color = color;

    modal.classList.remove('hidden');
  }

  _getEventFields(event) {
    switch (event.type) {
      case 'earthquake': return {
        'MAGNITUDE': `M${event.magnitude?.toFixed(1) || '?'}`,
        'DEPTH': `${event.depth?.toFixed(1) || '?'} km`,
        'SEVERITY': event.severity?.toUpperCase(),
        'PLACE': event.place || 'Unknown',
        'STATUS': event.status || 'Unknown',
        'LATITUDE': `${event.lat?.toFixed(4)}°`,
        'LONGITUDE': `${event.lng?.toFixed(4)}°`,
        'TIMESTAMP': this._formatTime(event.time),
      };
      case 'wildfire': return {
        'RADIATIVE PWR': `${event.frp?.toFixed(0) || '?'} MW`,
        'BRIGHTNESS': `${event.brightness?.toFixed(0) || '?'} K`,
        'SEVERITY': event.severity?.toUpperCase(),
        'REGION': event.place || 'Unknown',
        'LATITUDE': `${event.lat?.toFixed(4)}°`,
        'LONGITUDE': `${event.lng?.toFixed(4)}°`,
        'DETECTED': this._formatTime(event.time),
        'SOURCE': 'NASA FIRMS',
      };
      case 'flight': return {
        'CALLSIGN': event.callsign || 'Unknown',
        'ALTITUDE': event.altitude ? `${event.altitude.toLocaleString()} m` : 'Unknown',
        'VELOCITY': event.velocity ? `${event.velocity} km/h` : 'Unknown',
        'HEADING': event.heading ? `${Math.round(event.heading)}°` : 'Unknown',
        'COUNTRY': event.country || 'Unknown',
        'LATITUDE': `${event.lat?.toFixed(4)}°`,
        'LONGITUDE': `${event.lng?.toFixed(4)}°`,
        'UPDATED': this._formatTime(event.time),
      };
      case 'storm': return {
        'ALERT TYPE': event.alertType || 'Weather Alert',
        'WIND SPEED': event.windSpeed ? `${event.windSpeed} km/h` : 'Unknown',
        'SEVERITY': event.severity?.toUpperCase(),
        'LATITUDE': `${event.lat?.toFixed(4)}°`,
        'LONGITUDE': `${event.lng?.toFixed(4)}°`,
        'ISSUED': this._formatTime(event.time),
        'AUTHORITY': 'NOAA / NHC',
        'ICON': event.icon || '⬟',
      };
      case 'ship': return {
        'VESSEL TYPE': event.shipType || 'Unknown',
        'MMSI': event.mmsi || 'Unknown',
        'FLAG': event.flag || 'Unknown',
        'SPEED': event.speed ? `${event.speed} knots` : 'Unknown',
        'HEADING': event.heading ? `${Math.round(event.heading)}°` : 'Unknown',
        'LATITUDE': `${event.lat?.toFixed(4)}°`,
        'LONGITUDE': `${event.lng?.toFixed(4)}°`,
        'UPDATED': this._formatTime(event.time),
      };
      default: return { 'EVENT': event.title };
    }
  }

  // ── Helpers ──────────────────────────────────────────────
  _severityColor(severity) {
    const colors = {
      critical: '#ff006e',
      high: '#ff6b00',
      moderate: '#ffbe0b',
      low: '#39ff14',
    };
    return colors[severity] || colors.low;
  }

  _formatTime(date) {
    if (!date) return 'Unknown';
    try {
      return new Date(date).toLocaleString('en-GB', {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        timeZone: 'UTC', timeZoneName: 'short',
      });
    } catch { return 'Unknown'; }
  }

  _updateCount(layerName, count) {
    const el = document.getElementById(`count-${layerName}`);
    if (el) el.textContent = count.toLocaleString();
  }
}

// Export as global
window.MapLayerManager = MapLayerManager;
