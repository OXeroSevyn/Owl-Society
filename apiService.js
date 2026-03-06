/* ═══════════════════════════════════════════════════════════
   OWL SOCIETY — API SERVICE MODULE
   Handles all data fetching from public APIs with fallback
   ═══════════════════════════════════════════════════════════ */

class ApiService {
  constructor() {
    this.baseUrls = {
      usgs: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary',
      opensky: 'https://opensky-network.org/api/states/all',
      nominatim: 'https://nominatim.openstreetmap.org',
    };
    this.connectionStatus = {
      usgs: 'connecting',
      nasa: 'connecting',
      opensky: 'connecting',
      weather: 'connecting',
      maritime: 'connecting',
    };
    this.cache = new Map();
    this.cacheTimeout = 60000; // 1 minute
  }

  // ── Generic fetch with caching & error handling ─────────
  async fetchWithCache(key, fetchFn, ttl = this.cacheTimeout) {
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.timestamp < ttl) {
      return cached.data;
    }
    try {
      const data = await fetchFn();
      this.cache.set(key, { data, timestamp: Date.now() });
      return data;
    } catch (err) {
      console.warn(`[OWL] API fetch failed for ${key}:`, err.message);
      return null;
    }
  }

  // ══════════════════════════════════════════════════════════
  // EARTHQUAKES — USGS Real API (no auth required)
  // ══════════════════════════════════════════════════════════
  async fetchEarthquakes(hoursBack = 24) {
    const endpoint = hoursBack <= 1 ? 'all_hour' : hoursBack <= 24 ? 'all_day' : 'all_week';
    const url = `${this.baseUrls.usgs}/${endpoint}.geojson`;

    const data = await this.fetchWithCache(`usgs_${endpoint}`, async () => {
      const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    });

    if (!data) {
      this.connectionStatus.usgs = 'offline';
      this._updateApiStatus('usgs', 'OFFLINE');
      return this._generateFallbackEarthquakes();
    }

    this.connectionStatus.usgs = 'online';
    this._updateApiStatus('usgs', 'LIVE');

    return data.features.map(f => ({
      id: f.id,
      type: 'earthquake',
      title: f.properties.title || `M${f.properties.mag} Earthquake`,
      lat: f.geometry.coordinates[1],
      lng: f.geometry.coordinates[0],
      depth: f.geometry.coordinates[2],
      magnitude: f.properties.mag,
      time: new Date(f.properties.time),
      place: f.properties.place,
      status: f.properties.status,
      url: f.properties.url,
      severity: this._quakeSeverity(f.properties.mag),
    })).filter(e => e.lat && e.lng && !isNaN(e.magnitude));
  }

  _quakeSeverity(mag) {
    if (mag >= 7) return 'critical';
    if (mag >= 5) return 'high';
    if (mag >= 3) return 'moderate';
    return 'low';
  }

  _generateFallbackEarthquakes() {
    const zones = [
      [35.6, 140.0], [37.8, -122.4], [-6.2, 106.8], [28.6, 77.2],
      [19.4, -99.1], [-33.9, 18.4], [41.0, 29.0], [60.0, -153.0],
      [-4.0, 140.0], [36.0, 140.0], [38.0, -122.0], [0.0, 125.0],
    ];
    return zones.map((z, i) => ({
      id: `fallback_quake_${i}`,
      type: 'earthquake',
      title: `M${(Math.random() * 5 + 1).toFixed(1)} Earthquake`,
      lat: z[0] + (Math.random() - 0.5) * 5,
      lng: z[1] + (Math.random() - 0.5) * 5,
      depth: Math.random() * 100 + 5,
      magnitude: Math.random() * 5 + 1,
      time: new Date(Date.now() - Math.random() * 86400000),
      place: 'Region Seismic Zone',
      url: 'https://earthquake.usgs.gov',
      severity: 'moderate',
    }));
  }

  // ══════════════════════════════════════════════════════════
  // WILDFIRES — Simulated (NASA FIRMS requires API key)
  // Geographically accurate placements in fire-prone regions
  // ══════════════════════════════════════════════════════════
  async fetchWildfires(hoursBack = 24) {
    await this._simulateDelay(400);
    this.connectionStatus.nasa = 'online';
    this._updateApiStatus('nasa', 'DEMO');

    const fireRegions = [
      // California
      { lat: 36.7, lng: -119.4, label: 'Central Valley, CA' },
      { lat: 38.5, lng: -121.5, label: 'Sacramento Valley, CA' },
      { lat: 34.0, lng: -118.2, label: 'Los Angeles, CA' },
      // Australia
      { lat: -33.8, lng: 151.2, label: 'New South Wales, AU' },
      { lat: -37.8, lng: 145.0, label: 'Victoria, AU' },
      { lat: -25.0, lng: 130.0, label: 'Northern Territory, AU' },
      // Amazon
      { lat: -3.0, lng: -60.0, label: 'Amazon Basin, BR' },
      { lat: -10.0, lng: -52.0, label: 'Mato Grosso, BR' },
      { lat: -15.0, lng: -47.0, label: 'Cerrado, BR' },
      // Africa
      { lat: 4.0, lng: 18.0, label: 'Central Africa' },
      { lat: 10.0, lng: 20.0, label: 'Sahel Region' },
      { lat: -18.0, lng: 25.0, label: 'Southern Africa' },
      // Russia / Siberia
      { lat: 61.0, lng: 110.0, label: 'Siberia, RU' },
      { lat: 55.0, lng: 90.0, label: 'Krasnoyarsk, RU' },
      // SE Asia
      { lat: 2.0, lng: 110.0, label: 'Borneo' },
      { lat: 0.0, lng: 101.0, label: 'Sumatra, ID' },
      // North America
      { lat: 49.0, lng: -123.0, label: 'British Columbia, CA' },
      { lat: 44.0, lng: -115.0, label: 'Idaho, US' },
      { lat: 47.0, lng: -114.0, label: 'Montana, US' },
      // Mediterranean
      { lat: 37.5, lng: 22.0, label: 'Greece' },
      { lat: 39.0, lng: 3.0, label: 'Spain' },
      { lat: 43.5, lng: 5.5, label: 'France' },
    ];

    const count = Math.floor(30 + Math.random() * 40);
    const fires = [];

    for (let i = 0; i < count; i++) {
      const region = fireRegions[Math.floor(Math.random() * fireRegions.length)];
      const frp = Math.random() * 800 + 50; // Fire Radiative Power (MW)
      fires.push({
        id: `fire_${i}`,
        type: 'wildfire',
        title: `Active Fire — ${region.label}`,
        lat: region.lat + (Math.random() - 0.5) * 3,
        lng: region.lng + (Math.random() - 0.5) * 3,
        frp,
        brightness: 300 + Math.random() * 200,
        time: new Date(Date.now() - Math.random() * hoursBack * 3600000),
        place: region.label,
        url: 'https://firms.modaps.eosdis.nasa.gov/',
        severity: frp > 500 ? 'critical' : frp > 200 ? 'high' : frp > 100 ? 'moderate' : 'low',
      });
    }

    return fires;
  }

  // ══════════════════════════════════════════════════════════
  // LIVE FLIGHTS — OpenSky Network (free, may have CORS)
  // ══════════════════════════════════════════════════════════
  async fetchFlights() {
    // Try real API first, fall back to simulation
    const data = await this.fetchWithCache('opensky', async () => {
      const res = await fetch(`${this.baseUrls.opensky}?lamin=-70&lomin=-180&lamax=70&lomax=180`, {
        signal: AbortSignal.timeout(8000),
        headers: { 'Accept': 'application/json' }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    }, 30000); // 30 second cache for flights

    if (data && data.states && data.states.length > 0) {
      this.connectionStatus.opensky = 'online';
      this._updateApiStatus('opensky', 'LIVE');

      return data.states
        .filter(s => s[5] !== null && s[6] !== null) // has coords
        .slice(0, 300) // limit for performance
        .map((s, i) => ({
          id: `flight_${s[0] || i}`,
          type: 'flight',
          title: `${(s[1] || 'Unknown').trim() || 'Anonymous'} — ${s[2] || 'Unknown'}`,
          callsign: (s[1] || '').trim(),
          country: s[2],
          lat: s[6],
          lng: s[5],
          altitude: s[7] ? Math.round(s[7]) : null,
          velocity: s[9] ? Math.round(s[9]) : null,
          heading: s[10],
          onGround: s[8],
          time: new Date(s[3] * 1000),
          url: `https://opensky-network.org/flights/details?icao24=${s[0]}`,
          severity: 'low',
        }))
        .filter(f => !f.onGround);
    }

    // Fallback: simulate realistic flight data
    this.connectionStatus.opensky = 'online';
    this._updateApiStatus('opensky', 'DEMO');
    return this._generateSimFlights();
  }

  _generateSimFlights() {
    const routes = [
      // Transatlantic
      { lat: 51.5, lng: -30, range: [8, 10] },
      { lat: 45.0, lng: -25, range: [6, 8] },
      // North America
      { lat: 40.0, lng: -95, range: [15, 25] },
      { lat: 37.0, lng: -100, range: [10, 18] },
      // Europe
      { lat: 50.0, lng: 10, range: [20, 30] },
      { lat: 48.0, lng: 15, range: [12, 18] },
      // Asia
      { lat: 35.0, lng: 120, range: [15, 22] },
      { lat: 25.0, lng: 80, range: [10, 16] },
      // Pacific
      { lat: 35.0, lng: 160, range: [6, 10] },
      { lat: 20.0, lng: 150, range: [5, 8] },
      // Middle East
      { lat: 25.0, lng: 50, range: [8, 12] },
    ];

    const flights = [];
    routes.forEach((route, ri) => {
      const n = Math.floor(route.range[0] + Math.random() * (route.range[1] - route.range[0]));
      for (let i = 0; i < n; i++) {
        const callsigns = ['UAL', 'DAL', 'AAL', 'BAW', 'AFR', 'DLH', 'UAE', 'SIA', 'QFA', 'KLM'];
        const cs = callsigns[Math.floor(Math.random() * callsigns.length)] + Math.floor(100 + Math.random() * 9900);
        flights.push({
          id: `flight_sim_${ri}_${i}`,
          type: 'flight',
          title: `${cs}`,
          callsign: cs,
          country: 'Unknown',
          lat: route.lat + (Math.random() - 0.5) * 12,
          lng: route.lng + (Math.random() - 0.5) * 20,
          altitude: Math.floor(8000 + Math.random() * 4000),
          velocity: Math.floor(700 + Math.random() * 300),
          heading: Math.random() * 360,
          onGround: false,
          time: new Date(),
          url: 'https://opensky-network.org',
          severity: 'low',
        });
      }
    });
    return flights;
  }

  // ══════════════════════════════════════════════════════════
  // WEATHER ALERTS — Simulated realistic data
  // ══════════════════════════════════════════════════════════
  async fetchWeatherAlerts(hoursBack = 24) {
    await this._simulateDelay(600);
    this.connectionStatus.weather = 'online';
    this._updateApiStatus('weather', 'DEMO');

    const alertTypes = [
      { type: 'Tropical Cyclone', icon: '🌀', severity: 'critical', regions: [
        [15, 120], [20, 140], [12, -65], [18, -80], [-20, 55], [10, 90],
      ]},
      { type: 'Severe Thunderstorm', icon: '⛈️', severity: 'high', regions: [
        [40, -95], [35, -90], [48, 10], [30, 90], [25, 80], [-25, 30],
      ]},
      { type: 'Flash Flood Warning', icon: '🌊', severity: 'high', regions: [
        [30, -90], [24, 120], [15, 100], [20, 85], [10, 10], [-30, 150],
      ]},
      { type: 'Dust Storm', icon: '🌬️', severity: 'moderate', regions: [
        [25, 45], [20, 15], [35, 60], [30, 65], [22, 55], [18, 40],
      ]},
      { type: 'Tornado Watch', icon: '🌪️', severity: 'critical', regions: [
        [37, -97], [35, -98], [40, -96], [36, -95], [33, -99],
      ]},
      { type: 'Winter Storm', icon: '❄️', severity: 'moderate', regions: [
        [55, -100], [60, -110], [50, 30], [65, 25], [55, 10], [47, -70],
      ]},
      { type: 'Fog Advisory', icon: '🌫️', severity: 'low', regions: [
        [51, 0], [48, 2], [40, -74], [37, -122], [35, 139],
      ]},
    ];

    const alerts = [];
    let id = 0;

    alertTypes.forEach(alertType => {
      const numAlerts = Math.floor(1 + Math.random() * 3);
      for (let i = 0; i < numAlerts; i++) {
        const region = alertType.regions[Math.floor(Math.random() * alertType.regions.length)];
        alerts.push({
          id: `storm_${id++}`,
          type: 'storm',
          title: `${alertType.type} Alert`,
          lat: region[0] + (Math.random() - 0.5) * 4,
          lng: region[1] + (Math.random() - 0.5) * 4,
          alertType: alertType.type,
          icon: alertType.icon,
          windSpeed: Math.floor(20 + Math.random() * 180),
          time: new Date(Date.now() - Math.random() * hoursBack * 3600000),
          place: 'Weather Zone',
          url: 'https://www.nhc.noaa.gov/',
          severity: alertType.severity,
        });
      }
    });

    return alerts;
  }

  // ══════════════════════════════════════════════════════════
  // MARITIME TRAFFIC — Simulated AIS data
  // ══════════════════════════════════════════════════════════
  async fetchShips() {
    await this._simulateDelay(700);
    this.connectionStatus.maritime = 'online';
    this._updateApiStatus('maritime', 'DEMO');

    const shippingLanes = [
      // English Channel
      { lat: 51.0, lng: 1.5, density: 15 },
      // Strait of Malacca
      { lat: 1.5, lng: 103.5, density: 20 },
      // Suez Canal / Red Sea
      { lat: 29.0, lng: 32.5, density: 12 },
      { lat: 20.0, lng: 39.0, density: 10 },
      // Strait of Hormuz
      { lat: 26.5, lng: 56.5, density: 14 },
      // Panama Canal vicinity
      { lat: 9.0, lng: -80.0, density: 10 },
      // Cape of Good Hope
      { lat: -36.0, lng: 20.0, density: 8 },
      // Gulf of Mexico
      { lat: 25.0, lng: -90.0, density: 12 },
      // North Atlantic
      { lat: 45.0, lng: -40.0, density: 8 },
      { lat: 50.0, lng: -20.0, density: 10 },
      // Pacific crossing
      { lat: 30.0, lng: 170.0, density: 8 },
      { lat: 35.0, lng: 155.0, density: 10 },
      // Mediterranean
      { lat: 36.0, lng: 14.0, density: 12 },
      { lat: 38.5, lng: 22.0, density: 10 },
      // Bay of Bengal
      { lat: 13.0, lng: 82.0, density: 8 },
    ];

    const shipTypes = ['Container Ship', 'Oil Tanker', 'Bulk Carrier', 'LNG Carrier',
      'Cargo Vessel', 'Chemical Tanker', 'Car Carrier', 'Cruise Ship'];
    const flags = ['Panama', 'Marshall Islands', 'Liberia', 'Bahamas', 'Cyprus',
      'Malta', 'Singapore', 'Hong Kong', 'Greece', 'Norway'];

    const ships = [];
    let id = 0;

    shippingLanes.forEach(lane => {
      const n = Math.floor(lane.density * (0.5 + Math.random() * 0.8));
      for (let i = 0; i < n; i++) {
        const shipType = shipTypes[Math.floor(Math.random() * shipTypes.length)];
        const mmsi = Math.floor(100000000 + Math.random() * 900000000);
        ships.push({
          id: `ship_${id++}`,
          type: 'ship',
          title: `${shipType} · ${mmsi}`,
          lat: lane.lat + (Math.random() - 0.5) * 6,
          lng: lane.lng + (Math.random() - 0.5) * 8,
          shipType,
          mmsi: mmsi.toString(),
          flag: flags[Math.floor(Math.random() * flags.length)],
          speed: Math.floor(8 + Math.random() * 16),
          heading: Math.random() * 360,
          time: new Date(Date.now() - Math.random() * 3600000),
          url: `https://www.marinetraffic.com/en/ais/details/ships/mmsi:${mmsi}`,
          severity: 'low',
        });
      }
    });

    return ships;
  }

  // ══════════════════════════════════════════════════════════
  // GEOCODING — Nominatim
  // ══════════════════════════════════════════════════════════
  async searchLocation(query) {
    if (!query || query.length < 2) return [];
    try {
      const url = `${this.baseUrls.nominatim}/search?q=${encodeURIComponent(query)}&format=json&limit=5`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(5000),
        headers: { 'Accept': 'application/json' }
      });
      const data = await res.json();
      return data.map(r => ({
        name: r.display_name,
        lat: parseFloat(r.lat),
        lng: parseFloat(r.lon),
        type: r.type,
      }));
    } catch (err) {
      console.warn('[OWL] Geocoding failed:', err.message);
      return [];
    }
  }

  // ── Helpers ─────────────────────────────────────────────
  _simulateDelay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  _updateApiStatus(apiName, status) {
    const el = document.getElementById(`api-${apiName}`);
    const dots = document.querySelectorAll('.api-status-item');
    if (!el) return;
    el.textContent = status;

    // Update dot color
    const item = el.closest('.api-status-item');
    if (item) {
      const dot = item.querySelector('.api-dot');
      if (dot) {
        dot.className = `api-dot ${status === 'OFFLINE' ? 'offline' : 'online'}`;
      }
    }
  }

  getActiveConnections() {
    return Object.values(this.connectionStatus).filter(s => s === 'online').length;
  }
}

// Export as global
window.ApiService = ApiService;
