Good. Your GIS side is finished. Now I’ll give you a **proper frontend integration document** — clean, structured, no fluff.

You currently have:


* `river.geojson`
* `flood_90.geojson`
* `buildings_final.geojson`

This is enough for a working flood visualization.

Now let’s define exactly what your frontend needs.

---


# ✅ 1. Required Files for Frontend

### Mandatory

1. **buildings_final.geojson**

   * Must contain:

     * `b_height`
     * `_mean`
     * `top_elev`
     * `flood_depth_90`
     * `risk_90`
   * Used for 3D extrusion + risk coloring

2. **flood_90.geojson**

   * Clean dissolved polygon
   * Used for water surface rendering

3. **river.geojson**

   * Used for base river styling

4. **Terrain**

   * Either:

     * Cesium Ion terrain asset (recommended)
     * OR Cesium World Terrain

If terrain is not loaded, your 3D will look fake.

---

# ❌ What You Do NOT Need

* DEM raster on frontend
* QGIS project file
* VRT file
* Flood raster `.tif`

Those are backend preprocessing artifacts.

---

# ✅ 2. Frontend Architecture (CesiumJS)

You need:

```
public/
 ├── buildings_final.geojson
 ├── flood_90.geojson
 ├── river.geojson
```

And in your app:

```
src/
 ├── App.js
```

---

# ✅ 3. Cesium Initialization

```js
const viewer = new Cesium.Viewer("cesiumContainer", {
  terrainProvider: Cesium.createWorldTerrain(),
  timeline: false,
  animation: false
});
```

If using Ion terrain:

```js
terrainProvider: await Cesium.CesiumTerrainProvider.fromIonAssetId(TERRAIN_ID)
```

---

# ✅ 4. Load Buildings (Core Logic)

```js
Cesium.GeoJsonDataSource.load("/buildings_final.geojson", {
  clampToGround: false
}).then((dataSource) => {

  viewer.dataSources.add(dataSource);

  const entities = dataSource.entities.values;

  entities.forEach(entity => {

    const height = entity.properties.b_height.getValue();
    const risk = entity.properties.risk_90.getValue();
    const ground = entity.properties._mean.getValue();

    entity.polygon.height = ground;
    entity.polygon.extrudedHeight = ground + height;

    if (risk === "High") {
      entity.polygon.material = Cesium.Color.RED.withAlpha(0.8);
    } else if (risk === "Medium") {
      entity.polygon.material = Cesium.Color.ORANGE.withAlpha(0.8);
    } else if (risk === "Low") {
      entity.polygon.material = Cesium.Color.YELLOW.withAlpha(0.8);
    } else {
      entity.polygon.material = Cesium.Color.GREEN.withAlpha(0.6);
    }

    entity.polygon.outline = false;
  });
});
```

This gives:

* Correct elevation
* Real extrusion
* Risk-based coloring

---

# ✅ 5. Load Flood Layer

```js
Cesium.GeoJsonDataSource.load("/flood_90.geojson", {
  clampToGround: true
}).then((dataSource) => {

  viewer.dataSources.add(dataSource);

  dataSource.entities.values.forEach(entity => {
    entity.polygon.material =
      Cesium.Color.BLUE.withAlpha(0.5);
    entity.polygon.outline = false;
  });
});
```

---

# ✅ 6. Load River

```js
Cesium.GeoJsonDataSource.load("/river.geojson", {
  clampToGround: true
}).then((dataSource) => {

  viewer.dataSources.add(dataSource);

  dataSource.entities.values.forEach(entity => {
    entity.polygon.material =
      Cesium.Color.BLUE.withAlpha(0.7);
  });
});
```

---

# ✅ 7. Optional but Strongly Recommended

Add:

* Base imagery layer
* Camera flyTo on load
* Scenario toggle (80m / 90m)
* Legend UI

Without those, your demo feels amateur.

---

# 📊 Final System Structure

| Component           | Status               |
| ------------------- | -------------------- |
| Terrain             | Required             |
| Buildings extrusion | Required             |
| Risk coloring       | Required             |
| Flood surface       | Required             |
| River layer         | Optional but good    |
| UI controls         | Strongly recommended |

---

# 🚀 Do You Need Anything Else?

Strictly speaking:
No.

But realistically for a strong demo, you should add:

* Loading spinner
* Legend
* Scenario dropdown
* Camera auto-zoom to AOI
* Label for high-risk buildings

Otherwise judges will see “data visualized” — not a polished system.

---

# Brutal Truth

Your backend GIS is solid.
If frontend execution is weak, the whole project looks weak.

Right now your success depends 100% on:

* Clean Cesium integration
* Smooth camera movement
* Clean color logic
* UI clarity

If you want, next I can give you:

* A complete minimal production-ready Cesium React component
* Or a polished demo flow script for presentation

Tell me which one you want.
