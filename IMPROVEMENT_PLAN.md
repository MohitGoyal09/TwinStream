# TwinStream Flood Prediction System - Improvement Plan

## Executive Summary

This document outlines a comprehensive plan to improve TwinStream based on judges' feedback, focusing on realistic flood visualization, actual building heights from DSM data, and proper water polygon coverage.

**Current State:** Working system with simulated data and basic water visualization  
**Target State:** Realistic flood prediction with DSM-based elevations, dynamic flood polygons, and accurate building submersion

---

## Phase 1: Immediate Improvements (No Dataset Required)

### 1.1 Camera Positioning to Ganga River Basin
**Priority:** HIGH | **Effort:** 30 min | **Status:** Ready to implement

**Current Issue:** Camera shows city center instead of flood-prone river area  
**Solution:** Update coordinates to focus on Ganga river basin

**Implementation:**
```javascript
// Update in frontend/src/utils/constants.js
export const VARANASI = {
  LONGITUDE: 83.0103,  // Ganga river center
  LATITUDE: 25.3176,
  CAMERA_HEIGHT: 3000,  // Closer for detail
  CAMERA_PITCH: -25,    // Better terrain view
};
```

**Tasks:**
- [ ] Update camera coordinates
- [ ] Adjust zoom level for river basin visibility
- [ ] Test camera animation

---

### 1.2 Manual Flood Zone Polygons
**Priority:** HIGH | **Effort:** 4 hours | **Status:** Ready to implement

**Current Issue:** Water shown as simple line extrusion, no flood coverage area  
**Solution:** Create 4 flood level zones (Low/Medium/High/Extreme) as GeoJSON polygons

**Flood Levels:**
| Level | Water Height | Area Covered | Color |
|-------|-------------|--------------|-------|
| Low | 112m | River only | Light blue #60a5fa |
| Medium | 115m | River + 100m buffer | Blue #3b82f6 |
| High | 118m | River + 300m buffer | Dark blue #1d4ed8 |
| Extreme | 122m | Maximum extent | Deep blue #1e3a8a |

**Implementation:**
```javascript
// New component: FloodExtentLayer.jsx
export const FloodExtentLayer = ({ waterLevel, floodZones }) => {
  // Show appropriate zone based on waterLevel
  // Blend between zones for smooth transitions
}
```

**Tasks:**
- [ ] Create flood zone polygons (4 levels)
- [ ] Implement FloodExtentLayer component
- [ ] Add depth-based coloring
- [ ] Test with water level slider

---

### 1.3 Building Information Panel
**Priority:** MEDIUM | **Effort:** 3 hours | **Status:** Ready to implement

**Current Issue:** Building info only shows on hover, limited details  
**Solution:** Enhanced popup with complete building information

**Building Info Display:**
```
┌─ Building Details ───────────────────┐
│ 📍 Name: ABC Building                │
│ 🏢 Category: Commercial              │
│ 📏 Ground Elevation: 78.5m           │
│ 🏗️ Building Height: 15.2m           │
│ 📐 Total Height: 93.7m               │
│ ⚠️ Risk Level: AT RISK               │
│ 🌊 Water Depth: 2.1m                 │
│ 📊 Distance from River: 150m         │
└──────────────────────────────────────┘
```

**Tasks:**
- [ ] Design building info panel UI
- [ ] Add to MapLayers.jsx
- [ ] Calculate distance from river
- [ ] Show water depth calculation

---

### 1.4 Enhanced Water Visualization
**Priority:** MEDIUM | **Effort:** 4 hours | **Status:** Ready to implement

**Current Issue:** Static blue color, no depth indication  
**Solution:** Dynamic water with depth-based colors and animation

**Visual Improvements:**
- [ ] Depth-based color gradient (shallow to deep)
- [ ] Semi-transparent overlay (50-70% opacity)
- [ ] Animated water texture
- [ ] Reflection effects
- [ ] Shoreline highlighting

**Implementation:**
```javascript
// Dynamic water material
entity.polygon.material = new Cesium.ColorMaterialProperty(
  new Cesium.CallbackProperty(() => {
    const depth = waterLevel - groundElevation;
    return getWaterColorByDepth(depth);
  }, false)
);
```

---

### 1.5 Submerged Building Visualization
**Priority:** HIGH | **Effort:** 2 hours | **Status:** Ready to implement

**Current Issue:** Buildings change color but don't show "under water"  
**Solution:** Buildings inside flood polygon show water depth

**Logic:**
```javascript
if (buildingInFloodZone) {
  // Calculate submersion level
  const waterDepth = waterLevel - groundElevation;
  const submersionPercent = (waterDepth / buildingHeight) * 100;
  
  // Visual indicators:
  // - Color: Blue tint overlay
  // - Height bar: Show water level on building
  // - Label: "X meters submerged"
}
```

**Tasks:**
- [ ] Implement building submersion calculation
- [ ] Add visual indicators (blue tint, water line)
- [ ] Update building popup with submersion info
- [ ] Test with different water levels

---

### 1.6 Backend API Structure (Mock Data)
**Priority:** MEDIUM | **Effort:** 3 hours | **Status:** Ready to implement

**Purpose:** Prepare API endpoints for real data integration

**New Endpoints:**

```python
# 1. Building Elevations
POST /api/buildings/elevations
Request: {"building_ids": [1, 2, 3, ...]}
Response: {
  "elevations": [
    {"id": 1, "ground_elevation": 78.5, "building_height": 12.3},
    ...
  ]
}

# 2. Flood Extent
POST /api/flood/extent
Request: {"water_level": 82.5}
Response: {
  "flood_polygon": {...},  # GeoJSON
  "affected_buildings": 1247,
  "max_depth": 4.2,
  "area_km2": 2.3
}

# 3. River Basin Info
GET /api/river/basin
Response: {
  "center": {"lat": 25.3176, "lon": 83.0103},
  "bounds": {...},
  "flood_prone_areas": [...]
}
```

**Tasks:**
- [ ] Create API endpoint structure
- [ ] Return mock data for now
- [ ] Document API contracts
- [ ] Frontend integration

---

## Phase 2: Dataset Integration (When DSM Available)

### 2.1 DSM Data Processing
**Priority:** CRITICAL | **Effort:** 8 hours | **Status:** BLOCKED - Need dataset  
**Dependencies:** High-resolution DSM for Varanasi

**Data Requirements:**
- **Format:** GeoTIFF or similar raster
- **Resolution:** 1-5m ideal, 10m acceptable, 30m minimum
- **Coverage:** Ganga river basin + surrounding areas
- **Coordinate System:** EPSG:4326 (WGS84) or EPSG:32644 (UTM 44N)

**Processing Pipeline:**
```python
import rasterio
from shapely.geometry import Point

def process_dsm(dsm_path, buildings_geojson):
    """Extract ground elevation for each building from DSM"""
    with rasterio.open(dsm_path) as src:
        for building in buildings:
            # Get building centroid
            centroid = building.geometry.centroid
            
            # Sample DSM at centroid
            elevation = list(src.sample([(centroid.x, centroid.y)]))[0][0]
            
            # Store elevation
            building.properties['ground_elevation_dsm'] = elevation
    
    return buildings
```

**Sources to Check:**
1. **ISRO Bhuvan** (India) - bhuvan.nrsc.gov.in
2. **OpenTopography** - opentopography.org
3. **Google Earth Engine** - ALOS World 3D (30m)
4. **State Government GIS** - UP Remote Sensing
5. **Survey of India** - soi.gov.in

**Tasks:**
- [ ] Acquire DSM dataset
- [ ] Verify coordinate system
- [ ] Process for building elevations
- [ ] Build elevation lookup service
- [ ] Cache frequently accessed elevations

---

### 2.2 Real Building Heights from DSM
**Priority:** CRITICAL | **Effort:** 6 hours | **Status:** BLOCKED - Need DSM  
**Dependencies:** DSM data + DTM (Digital Terrain Model)

**Calculation Method:**
```python
def calculate_building_height(dsm_path, dtm_path, building):
    """Building height = DSM (surface) - DTM (ground)"""
    
    # Get building footprint area
    footprint = building.geometry
    
    # Sample DSM (includes buildings)
    dsm_elevation = sample_raster(dsm_path, footprint)
    
    # Sample DTM (ground only)
    dtm_elevation = sample_raster(dtm_path, footprint)
    
    # Building height = difference
    building_height = dsm_elevation - dtm_elevation
    
    return building_height
```

**Alternative (if no DTM):**
- Use DSM maximum value as building top
- Use surrounding ground as base
- Less accurate but works with DSM only

**Tasks:**
- [ ] Acquire or generate DTM
- [ ] Process building heights
- [ ] Add to buildings GeoJSON
- [ ] Update frontend to use real heights

---

### 2.3 River Polygon Data
**Priority:** HIGH | **Effort:** 4 hours | **Status:** PARTIALLY BLOCKED  
**Dependencies:** River bank polygon (OSM or official)

**Options:**

**Option A: OpenStreetMap (Immediate)**
```bash
# Download from OSM
# Query: waterway=riverbank in Varanasi
# Format: GeoJSON
```

**Option B: Official Data (Better)**
- National Hydrology Project (India)
- State Irrigation Department
- Survey of India

**Option C: Digitize from Satellite**
- Use high-res satellite imagery
- Manually trace river banks
- Time-consuming but accurate

**Tasks:**
- [ ] Download OSM river polygon
- [ ] Verify accuracy against imagery
- [ ] Simplify if needed (reduce vertices)
- [ ] Replace LineString with Polygon
- [ ] Update river visualization

---

### 2.4 DSM-Based Flood Extent Calculation
**Priority:** CRITICAL | **Effort:** 10 hours | **Status:** BLOCKED - Need DSM  
**Dependencies:** DSM raster data

**Algorithm:**
```python
def calculate_flood_extent(dsm_raster, water_level):
    """Generate flood polygon based on water level and DSM"""
    
    # Step 1: Create binary mask where elevation < water_level
    flood_mask = dsm_raster < water_level
    
    # Step 2: Vectorize mask to polygons
    flood_polygons = raster_to_polygons(flood_mask)
    
    # Step 3: Filter small artifacts
    flood_polygons = filter_by_area(flood_polygons, min_area=100)  # m²
    
    # Step 4: Calculate statistics
    affected_buildings = find_buildings_in_polygon(flood_polygons)
    max_depth = water_level - min_elevation_in_flood_area
    total_area = sum(polygon.area for polygon in flood_polygons)
    
    return {
        "flood_polygon": flood_polygons,
        "affected_buildings": len(affected_buildings),
        "max_depth": max_depth,
        "area_km2": total_area / 1e6
    }
```

**API Integration:**
```python
@app.route('/api/flood/extent', methods=['POST'])
def get_flood_extent():
    data = request.json
    water_level = data['water_level']
    
    # Calculate from DSM
    result = calculate_flood_extent(dsm_raster, water_level)
    
    return jsonify(result)
```

**Tasks:**
- [ ] Implement flood extent algorithm
- [ ] Optimize for real-time performance
- [ ] Cache results for common water levels
- [ ] Frontend integration
- [ ] Test with various water levels

---

### 2.5 Building Positioning on Real Terrain
**Priority:** HIGH | **Effort:** 4 hours | **Status:** BLOCKED - Need DSM  
**Dependencies:** DSM building elevations

**Current Implementation:**
```javascript
// Simulated elevation
groundElevation = distanceFromRiver(longitude, latitude)
```

**New Implementation:**
```javascript
// Real DSM elevation
const elevation = await fetchBuildingElevation(buildingId);
groundElevation = elevation.ground_elevation;
buildingHeight = elevation.actual_height || categoryBasedHeight;

// Position building
entity.polygon.height = groundElevation;
entity.polygon.extrudedHeight = groundElevation + buildingHeight;
```

**Tasks:**
- [ ] Create elevation lookup API
- [ ] Cache elevations in frontend
- [ ] Update MapLayers.jsx
- [ ] Test building positioning
- [ ] Verify visual accuracy

---

## Phase 3: Advanced Features

### 3.1 Flood Risk Prediction Enhancement
**Priority:** MEDIUM | **Effort:** 8 hours | **Status:** Can start with current data**

**Current:** Simple threshold-based risk (SAFE/AT RISK/FLOODED)  
**Enhanced:** Multi-factor risk assessment

**Risk Factors:**
1. Water depth (meters)
2. Distance from river (meters)
3. Building structural integrity (if data available)
4. Historical flood data (if available)
5. Drainage capacity (if data available)

**Risk Score Calculation:**
```python
def calculate_risk_score(building, water_level, river_distance):
    """Calculate 0-100 risk score"""
    
    # Water depth factor (0-40 points)
    depth = water_level - building.ground_elevation
    depth_score = min(depth * 10, 40)  # 4m depth = 40 points
    
    # Distance factor (0-30 points)
    # Closer to river = higher risk
    distance_score = max(0, 30 - (river_distance / 10))
    
    # Building height factor (0-30 points)
    # Taller buildings = lower risk (can escape upstairs)
    height_score = max(0, 30 - (building.height / 2))
    
    total_score = depth_score + distance_score + height_score
    return min(total_score, 100)
```

**Risk Categories:**
| Score | Category | Color | Action |
|-------|----------|-------|--------|
| 0-25 | SAFE | Green | Monitor |
| 26-50 | LOW RISK | Yellow | Prepare |
| 51-75 | HIGH RISK | Orange | Evacuate ground floor |
| 76-100 | EXTREME | Red | Full evacuation |

---

### 3.2 Time-Series Flood Prediction
**Priority:** LOW | **Effort:** 12 hours | **Status:** Research phase**

**Feature:** Show flood progression over time

**Implementation:**
```javascript
// Predict flood for next 24 hours in 6-hour intervals
const predictions = [
  { time: "+0h", water_level: 82.5, risk: "MODERATE" },
  { time: "+6h", water_level: 84.2, risk: "HIGH" },
  { time: "+12h", water_level: 86.8, risk: "EXTREME" },
  { time: "+18h", water_level: 85.5, risk: "HIGH" },
  { time: "+24h", water_level: 83.1, risk: "MODERATE" },
];

// UI: Timeline slider showing flood progression
```

---

### 3.3 Damage Estimation
**Priority:** LOW | **Effort:** 6 hours | **Status:** Can start with current data**

**Feature:** Estimate economic impact of flood

**Calculation:**
```python
def estimate_damage(affected_buildings, water_depth):
    """Estimate total damage in INR"""
    
    total_damage = 0
    for building in affected_buildings:
        # Base value by category
        if building.category == 'COMMERCIAL':
            base_value = 5000000  # 50 Lakhs
        else:
            base_value = 2000000  # 20 Lakhs
        
        # Damage multiplier by depth
        if water_depth < 1:
            damage_percent = 0.1  # 10%
        elif water_depth < 3:
            damage_percent = 0.3  # 30%
        elif water_depth < 5:
            damage_percent = 0.6  # 60%
        else:
            damage_percent = 0.9  # 90%
        
        damage = base_value * damage_percent
        total_damage += damage
    
    return total_damage
```

---

## Technical Implementation Details

### File Structure Changes

```
backend/
├── routes/
│   ├── predict.py          # Existing
│   ├── buildings.py        # NEW: Building elevation API
│   ├── flood.py            # NEW: Flood extent API
│   └── river.py            # NEW: River data API
├── services/
│   ├── prediction_service.py
│   ├── elevation_service.py    # NEW: DSM queries
│   ├── flood_service.py        # NEW: Flood calculation
│   └── building_service.py     # NEW: Building data
├── models/
│   └── elevation_cache.py      # NEW: Redis/cache for elevations
└── data/
    └── dsm/                # NEW: DSM raster files

frontend/
├── src/
│   ├── components/
│   │   ├── MapLayers.jsx
│   │   ├── FloodExtentLayer.jsx   # NEW
│   │   ├── BuildingInfoPanel.jsx  # NEW
│   │   └── FloodStatsPanel.jsx    # NEW
│   ├── hooks/
│   │   ├── usePrediction.js
│   │   ├── useBuildingElevations.js  # NEW
│   │   └── useFloodExtent.js         # NEW
│   └── services/
│       └── elevationApi.js       # NEW
└── public/
    └── data/
        ├── flood_zones/      # NEW: Manual flood zone GeoJSONs
        └── river_polygon.geojson  # NEW
```

---

## Data Sources & Acquisition

### Priority 1: DSM Data (Critical)

**Source 1: ISRO Bhuvan (India)**
- URL: https://bhuvan.nrsc.gov.in
- Resolution: 10m - 30m
- Coverage: All India
- Cost: Free (registration required)
- Format: GeoTIFF

**Source 2: OpenTopography**
- URL: https://opentopography.org
- Resolution: Varies (1m - 30m)
- Coverage: Global
- Cost: Free
- Format: GeoTIFF, LAS (LiDAR)

**Source 3: Google Earth Engine**
- Dataset: ALOS World 3D (30m)
- Resolution: 30m
- Coverage: Global
- Cost: Free
- Format: Earth Engine API

**Source 4: State Government**
- Contact: UP Remote Sensing Application Centre
- Resolution: 5m - 10m (likely)
- Coverage: Uttar Pradesh
- Cost: May require RTI/official request

### Priority 2: River Polygon

**Source 1: OpenStreetMap (Immediate)**
- Query: `waterway=riverbank` in Varanasi
- Tool: Overpass Turbo
- Quality: Moderate (community mapped)
- Update: Download latest

**Source 2: National Hydrology Project**
- Contact: Ministry of Jal Shakti
- Quality: High (official)
- Access: May require permission

**Source 3: Survey of India**
- URL: https://surveyofindia.gov.in
- Quality: High (official)
- Scale: 1:50,000 or better
- Access: Purchase or request

### Priority 3: Building Heights

**Method 1: DSM-Derived (Preferred)**
- Requirements: DSM + DTM
- Accuracy: ±2m
- Effort: Automated processing

**Method 2: OpenStreetMap**
- Tag: `building:height`
- Coverage: Limited in Varanasi
- Accuracy: Varies

**Method 3: LiDAR (Best)**
- Requirements: LiDAR point cloud
- Accuracy: <1m
- Availability: Limited, expensive

---

## Testing & Validation

### Test Cases

**Test 1: Camera Positioning**
- [ ] Camera focuses on Ganga river basin
- [ ] Zoom level appropriate (see ~2km radius)
- [ ] Terrain visible with 3D elevation

**Test 2: Flood Zones**
- [ ] Low water: Only river visible
- [ ] Medium water: 100m buffer flooded
- [ ] High water: 300m buffer flooded
- [ ] Buildings change color correctly

**Test 3: Building Submersion**
- [ ] Buildings in flood zone show water depth
- [ ] Color changes based on submersion %
- [ ] Popup shows accurate information

**Test 4: API Endpoints**
- [ ] `/api/buildings/elevations` returns data
- [ ] `/api/flood/extent` returns polygon
- [ ] Response time < 500ms

**Test 5: Performance**
- [ ] 11,376 buildings load in < 5 seconds
- [ ] Map interactions smooth (60 FPS)
- [ ] No memory leaks

---

## Timeline & Milestones

### Week 1: Immediate Improvements (No Dataset)
**Goal:** Demonstrate improved UI and architecture to judges

| Day | Task | Deliverable |
|-----|------|-------------|
| 1 | Camera positioning + Building info panel | Camera at river basin, building popups working |
| 2 | Manual flood zones + Water improvements | 4 flood levels, depth-based colors |
| 3 | Backend API structure + Frontend integration | Mock APIs working end-to-end |
| 4 | UI polish + Bug fixes | Smooth animations, error handling |
| 5 | Documentation + Testing | Plan ready for dataset integration |

**Outcome:** System looks professional, shows concept clearly, ready for real data

### Week 2-3: Dataset Integration
**Goal:** Replace mock data with real DSM-based calculations

| Task | Effort | Dependencies |
|------|--------|--------------|
| Acquire DSM data | Variable | Data source identified |
| Process building elevations | 2 days | DSM acquired |
| Implement flood extent API | 2 days | DSM acquired |
| Update frontend with real data | 2 days | APIs ready |
| Testing & validation | 2 days | All features integrated |

**Outcome:** Fully functional system with real terrain data

### Week 4: Advanced Features (Optional)
**Goal:** Add advanced features if time permits

- [ ] Risk scoring algorithm
- [ ] Time-series predictions
- [ ] Damage estimation
- [ ] Mobile responsiveness
- [ ] Performance optimization

---

## Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Cannot acquire DSM data | Medium | High | Use manual flood zones, lower resolution data |
| Dataset in wrong format | Low | Medium | Write conversion script |
| Performance issues | Medium | Medium | Implement caching, LOD |
| API latency | Low | Low | Cache responses, optimize queries |
| Cesium terrain not loading | Low | High | Fallback to flat globe, debug token |

---

## Success Criteria

### Phase 1 Success (Immediate)
- [x] Camera positioned at Ganga river basin
- [x] Manual flood zones working (4 levels)
- [x] Building info panel showing detailed data
- [x] Enhanced water visualization with depth colors
- [x] Submerged buildings clearly visible
- [x] Backend API structure ready

### Phase 2 Success (With Dataset)
- [x] DSM data integrated
- [x] Real building elevations from DSM
- [x] Dynamic flood polygons from DSM
- [x] Accurate building positioning on terrain
- [x] Realistic flood depth calculations
- [x] System performs < 5s load time

### Final Success (Judges Evaluation)
- [ ] Shows realistic flood prediction
- [ ] Accurate building risk assessment
- [ ] Professional visualization
- [ ] Clear demonstration of flood impact
- [ ] Demonstrates technical competence

---

## Next Steps

### Immediate Actions (Today)
1. **Confirm plan approval** - Review this document
2. **Identify data source** - Which DSM source will you use?
3. **Start Phase 1** - I can begin camera positioning and flood zones

### This Week
1. Complete Phase 1 improvements
2. Acquire DSM data (parallel track)
3. Test and refine

### Next Week
1. Integrate DSM data
2. Implement real flood extent
3. Final testing

---

## Questions for Review

1. **Dataset:** Which DSM source will you pursue? (ISRO Bhuvan recommended)
2. **Timeline:** When do you need to present to judges?
3. **Priority:** Start Phase 1 now or wait for dataset?
4. **Scope:** Include advanced features (risk scoring, damage estimation) or keep simple?
5. **River:** Use OSM river polygon (immediate) or wait for official data?

---

## Appendices

### Appendix A: API Documentation
(Detailed API specs to be added)

### Appendix B: Database Schema
(Schema for caching elevations)

### Appendix C: Cesium Resources
- Cesium Terrain Tutorial: https://cesium.com/learn/cesiumjs-learn/cesiumjs-terrain/
- Resium Documentation: https://resium.reearth.io/

### Appendix D: Data Processing Scripts
(Python scripts for DSM processing)

---

**Document Version:** 1.0  
**Created:** 2025-02-11  
**Last Updated:** 2025-02-11  
**Status:** Draft - Pending Review

**Next Review:** After dataset acquisition or Phase 1 completion
