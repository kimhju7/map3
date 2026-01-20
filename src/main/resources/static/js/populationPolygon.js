let populationPolygonLayer = null;
let popupOverlay = null;

/* ===============================
   ✔ 정규화
================================ */
function normalize(val, min, max) {
    if (max - min === 0) return 0;
    return (val - min) / (max - min);
}

/* ===============================
   ✔ DB 로드
================================ */
async function loadDB(type) {
    const res = await fetch(`/api/data/${type}`);
    const data = await res.json();

    return data.map(d => {
        let lon, lat, dong = null, pop = 0;

        if (type === "cctv") {
            lon = parseFloat(d.경도 || d.longitude);
            lat = parseFloat(d.위도 || d.latitude);
            dong = d.dong || d.행정동;
        }
        else if (type === "police") {
            lon = parseFloat(d.X || d.x);
            lat = parseFloat(d.Y || d.y);
            dong = d.dong || d.행정동;
        }
        else if (type === "streetlight") {
            lon = parseFloat(d.longitude || d.Longitude);
            lat = parseFloat(d.latitude || d.Latitude);
            dong = d.dong || d.행정동;
        }
        else if (type === "population") {
            lon = parseFloat(d.longitude || d.Longitude);
            lat = parseFloat(d.latitude || d.Latitude);
            dong = d.dong || d.행정동;
            pop = parseInt(d["인구수_계"] || d.total_population || 0);
        }

        if (isNaN(lon) || isNaN(lat) || !dong) return null;
        return { lon, lat, dong, pop };
    }).filter(Boolean);
}

/* ===============================
   ✔ Polygon Layer 생성
================================ */
async function createPopulationPolygonLayer() {

    const [cctv, police, street, population] = await Promise.all([
        loadDB("cctv"),
        loadDB("police"),
        loadDB("streetlight"),
        loadDB("population")
    ]);

    const geoRes = await fetch("/geojson/dong.geojson");
    const geojson = await geoRes.json();

    const dongMap = {};

    function collect(list, type) {
        list.forEach(d => {
            if (!dongMap[d.dong]) {
                dongMap[d.dong] = { pop: 0, cctv: 0, police: 0, street: 0 };
            }
            if (type === "population") dongMap[d.dong].pop += d.pop;
            if (type === "cctv") dongMap[d.dong].cctv++;
            if (type === "police") dongMap[d.dong].police++;
            if (type === "street") dongMap[d.dong].street++;
        });
    }

    collect(population, "population");
    collect(cctv, "cctv");
    collect(police, "police");
    collect(street, "street");

    const vals = Object.values(dongMap);
    const minPop = Math.min(...vals.map(d => d.pop)), maxPop = Math.max(...vals.map(d => d.pop));
    const minC = Math.min(...vals.map(d => d.cctv)), maxC = Math.max(...vals.map(d => d.cctv));
    const minP = Math.min(...vals.map(d => d.police)), maxP = Math.max(...vals.map(d => d.police));
    const minS = Math.min(...vals.map(d => d.street)), maxS = Math.max(...vals.map(d => d.street));

    const features = new ol.format.GeoJSON().readFeatures(geojson, {
        featureProjection: "EPSG:3857"
    });

    features.forEach(f => {
        const dong = f.get("dong") || f.get("행정동");
        const d = dongMap[dong];
        if (!d) return;

        const risk =
            normalize(d.pop, minPop, maxPop) * 0.4 +
            (1 - normalize(d.cctv, minC, maxC)) * 0.2 +
            (1 - normalize(d.police, minP, maxP)) * 0.2 +
            (1 - normalize(d.street, minS, maxS)) * 0.2;

        f.setProperties({ dong, risk, ...d });
    });

    function polygonStyle(feature) {
        const r = feature.get("risk") || 0;

        const color =
            r > 0.75 ? "rgba(200,0,0,0.65)" :
                r > 0.55 ? "rgba(255,80,0,0.6)" :
                    r > 0.35 ? "rgba(255,200,0,0.6)" :
                        "rgba(0,180,80,0.6)";

        return new ol.style.Style({
            fill: new ol.style.Fill({ color }),
            stroke: new ol.style.Stroke({ color: "#222", width: 1 })
        });
    }

    return new ol.layer.Vector({
        source: new ol.source.Vector({ features }),
        style: polygonStyle,
        zIndex: 20,
        visible: false
    });
}

/* ===============================
   ✔ Click Popup
================================ */
function initPolygonClickPopup() {

    const el = document.createElement("div");
    el.style.cssText = `
        background:white;
        padding:8px 12px;
        border-radius:6px;
        border:1px solid #333;
        font-size:12px;
        min-width:150px;
    `;

    document.body.appendChild(el);

    popupOverlay = new ol.Overlay({
        element: el,
        offset: [0, -10],
        positioning: "bottom-center"
    });

    map.addOverlay(popupOverlay);

    map.on("singleclick", e => {
        const feature = map.forEachFeatureAtPixel(e.pixel, f => f);

        if (feature && feature.get("risk") != null) {
            const dong = feature.get("dong");
            const risk = (feature.get("risk") * 100).toFixed(1);

            el.innerHTML = `
                <b>${dong}</b><br>
                위험도: ${risk}<br>
                인구: ${feature.get("pop")}<br>
                CCTV: ${feature.get("cctv")}<br>
                경찰: ${feature.get("police")}<br>
                가로등: ${feature.get("street")}
            `;

            popupOverlay.setPosition(e.coordinate);
        } else {
            popupOverlay.setPosition(undefined);
        }
    });
}

/* ===============================
   ✔ 토글
================================ */
window.togglePopulationPolygon = async function (checked) {

    if (!populationPolygonLayer) {
        populationPolygonLayer = await createPopulationPolygonLayer();
        map.addLayer(populationPolygonLayer);
        initPolygonClickPopup();
    }

    populationPolygonLayer.setVisible(checked);
};
