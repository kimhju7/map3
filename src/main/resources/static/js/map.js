// 1️⃣ VWorld 지도 생성
const map = new vw.ol3.Map("map", {
    basemapType: vw.ol3.BasemapType.GRAPHIC,
    controlDensity: vw.ol3.DensityType.BASIC,
    interactionDensity: vw.ol3.DensityType.BASIC,
    controlsAutoArrange: true,
    initPosition: vw.ol3.CameraPosition
});

map.getView().setCenter(ol.proj.fromLonLat([127.12, 37.42]));
map.getView().setZoom(12);

const pointLayers = {};
let heatmapLayer = null;
let riskBgLayer = null;

// ✔ 성남시 BBOX
const SEONGNAM_BBOX = {
    minX: 127.05,
    maxX: 127.22,
    minY: 37.35,
    maxY: 37.50
};

function isInSeongnam(lon, lat) {
    return lon >= SEONGNAM_BBOX.minX &&
        lon <= SEONGNAM_BBOX.maxX &&
        lat >= SEONGNAM_BBOX.minY &&
        lat <= SEONGNAM_BBOX.maxY;
}

// 2️⃣ DB 데이터 로드
async function loadDBData(type) {
    try {
        const res = await fetch(`/api/data/${type}`);
        const data = await res.json();

        return data.map(d => {
            let lon, lat, weight;

            if (type === "police") {
                lon = parseFloat(d.X || d.x);
                lat = parseFloat(d.Y || d.y);
                weight = parseFloat(d.weight);
            } else if (type === "cctv") {
                lon = parseFloat(d.경도 || d.longitude);
                lat = parseFloat(d.위도 || d.latitude);
                weight = parseFloat(d.weight);
            } else if (type === "streetlight") {
                lon = parseFloat(d.longitude || d.Longitude);
                lat = parseFloat(d.latitude || d.Latitude);
                weight = parseFloat(d.weight);
            }

            if (isNaN(lon) || isNaN(lat)|| isNaN(weight)) return null;
            if (!isInSeongnam(lon, lat)) return null;

            return { lon, lat, weight };
        }).filter(Boolean);
    } catch (e) {
        console.error("로드 실패", e);
        return [];
    }
}

// 거리 계산(m)
function distanceMeters(coord1, coord2) {
    const R = 6371000;
    const toRad = d => d * Math.PI / 180;

    const dLat = toRad(coord2[1]-coord1[1]);
    const dLon = toRad(coord2[0]-coord1[0]);

    const a = Math.sin(dLat/2)**2 +
        Math.cos(toRad(coord1[1])) *
        Math.cos(toRad(coord2[1])) *
        Math.sin(dLon/2)**2;

    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

// 3️⃣ 안전도 격자 생성 (200m 기준)
function createSafetyHeatmap(cctv, police, streetlight) {

    const allPlaces = [
        ...cctv.map(p => ({ ...p, base: 1.0 })),
        ...police.map(p => ({ ...p, base: 1.3 })),
        ...streetlight.map(p => ({ ...p, base: 0.7 }))
    ];

    const features = allPlaces.map(p => {
        const safetyWeight = Math.max(
            0.25,
            Math.min(1.0, p.weight * p.base)
        );

        return new ol.Feature({
            geometry: new ol.geom.Point(
                ol.proj.fromLonLat([p.lon, p.lat])
            ),
            weight: safetyWeight
        });
    });

    return new ol.layer.Heatmap({
        source: new ol.source.Vector({ features }),
        radius: 25,
        blur: 35,
        gradient: [
            'rgba(0,0,0,0)',
            'rgba(80,200,120,0.55)',
            'rgba(90,170,255,0.45)'
        ],
        opacity: 0.65,
        zIndex: 3,
        visible: true
    });
}

// 업데이트 카운트
function updateCountDisplay(c, p, s) {
    const setInner = (id, val) => { if(document.getElementById(id)) document.getElementById(id).innerText = val.toLocaleString() + "개"; };
    setInner("cctv-count", c);
    setInner("police-count", p);
    setInner("streetlight-count", s);
}

let dangerBaseLayer = null;

// 5️⃣ 초기화
async function initLayers() {

    const [cctv, police, streetlight] = await Promise.all([
        loadDBData("cctv"),
        loadDBData("police"),
        loadDBData("streetlight")
    ]);

    updateCountDisplay(cctv.length, police.length, streetlight.length);

    // 🔴 위험 배경 (초기 OFF)
    riskBgLayer = createRiskBackgroundLayer();
    riskBgLayer.setVisible(false);
    map.addLayer(riskBgLayer);

    // 🔵 안전 히트맵 (초기 OFF)
    heatmapLayer = createSafetyHeatmap(cctv, police, streetlight);
    heatmapLayer.setVisible(false);
    map.addLayer(heatmapLayer);

    // ⚪ 점 레이어
    pointLayers.cctv = createVectorLayer(cctv, 'rgba(255,0,0,0.85)', 5);
    pointLayers.police = createVectorLayer(police, 'rgba(0,0,255,0.85)', 6);
    pointLayers.streetlight = createVectorLayer(streetlight, 'rgba(255,165,0,0.85)', 4);

    map.addLayer(pointLayers.cctv);
    map.addLayer(pointLayers.police);
    map.addLayer(pointLayers.streetlight);
}

// 6️⃣ 점 레이어 토글
function togglePointLayer(name, isChecked) {
    if (pointLayers[name]) {
        pointLayers[name].setVisible(isChecked);
    }
}

// 7️⃣ 위험 격자 + 히트맵 토글
function toggleRiskGrid(isChecked) {
    if (riskBgLayer) riskBgLayer.setVisible(isChecked);
    if (heatmapLayer) heatmapLayer.setVisible(isChecked);
}

// ✔ 점 레이어 생성
function createVectorLayer(data, color, radius) {

    const features = data.map(d => new ol.Feature({
        geometry: new ol.geom.Point(
            ol.proj.fromLonLat([d.lon, d.lat])
        )
    }));

    return new ol.layer.Vector({
        source: new ol.source.Vector({ features }),
        style: new ol.style.Style({
            image: new ol.style.Circle({
                radius,
                fill: new ol.style.Fill({ color }),
                stroke: new ol.style.Stroke({
                    color: "#ffffff",
                    width: 1
                })
            })
        }),
        zIndex: 10,
        visible: true
    });
}

// 위험배경 레이어
function createRiskBackgroundLayer() {

    const features = [];

    for (let lon = SEONGNAM_BBOX.minX; lon <= SEONGNAM_BBOX.maxX; lon += 0.008) {
        for (let lat = SEONGNAM_BBOX.minY; lat <= SEONGNAM_BBOX.maxY; lat += 0.008) {

            features.push(new ol.Feature({
                geometry: new ol.geom.Point(
                    ol.proj.fromLonLat([lon, lat])
                ),
                weight: 0.6   // ✅ 기존 0.35 → 0.6
            }));
        }
    }

    return new ol.layer.Heatmap({
        source: new ol.source.Vector({ features }),
        radius: 120,
        blur: 100,
        gradient: [
            'rgba(0,0,0,0)',
            'rgba(255,20,20,0.40)'
        ],
        opacity: 0.9,
        zIndex: 1,
        visible: false
    });
}

// 줌 레벨별 안전 히트맵 설정
const heatmapZoomConfig = [
    { minZoom: 0,  maxZoom: 11, radius: 12, blur: 18, opacity: 0.45 },
    { minZoom: 12, maxZoom: 13, radius: 22, blur: 30, opacity: 0.55 },
    { minZoom: 14, maxZoom: 15, radius: 35, blur: 50, opacity: 0.60 },
    { minZoom: 16, maxZoom: 99, radius: 45, blur: 65, opacity: 0.65 }
];

// 줌 레벨에 따라 안전/위험 히트맵 업데이트
function applyHeatmapByZoom() {

    const zoom = map.getView().getZoom();
    const cfg = heatmapZoomConfig.find(z => zoom >= z.minZoom && zoom <= z.maxZoom);
    if (!cfg) return;

    // 🔵 안전 히트맵
    if (heatmapLayer) {
        heatmapLayer.setRadius(cfg.radius);
        heatmapLayer.setBlur(cfg.blur);
        heatmapLayer.setOpacity(cfg.opacity);
    }

    // 🔴 위험 배경 히트맵
    if (riskBgLayer) {
        let dangerRadius, dangerBlur, dangerOpacity, dangerGradient;

        if (zoom >= 16) {
            dangerRadius = 180;
            dangerBlur   = 35;
            dangerOpacity = 1.0;
            dangerGradient = [
                'rgba(0,0,0,0)',
                'rgba(255,0,0,0.75)' // 확대 시 빨강 강조
            ];
        } else if (zoom >= 14) {
            dangerRadius = cfg.radius * 2.6;
            dangerBlur   = cfg.blur * 1.8;
            dangerOpacity = 0.85;
            dangerGradient = [
                'rgba(0,0,0,0)',
                'rgba(255,25,25,0.60)'
            ];
        } else {
            dangerRadius = cfg.radius * 3.0;
            dangerBlur   = cfg.blur * 2.8;
            dangerOpacity = 0.65;
            dangerGradient = [
                'rgba(0,0,0,0)',
                'rgba(255,40,40,0.45)'
            ];
        }

        riskBgLayer.setRadius(dangerRadius);
        riskBgLayer.setBlur(dangerBlur);
        riskBgLayer.setOpacity(dangerOpacity);
        riskBgLayer.setGradient(dangerGradient);
    }
}

// 안전 히트맵 gradient 조정 (줌 확대 시)
function applyHeatmapGradientByZoom() {
    if (!heatmapLayer) return;

    const zoom = map.getView().getZoom();

    if (zoom >= 15) {
        heatmapLayer.setGradient([
            'rgba(80,200,120,0.55)',
            'rgba(80,160,255,0.45)'
        ]);
    } else {
        heatmapLayer.setGradient([
            'rgba(80,200,120,0.45)',
            'rgba(80,160,255,0.60)'
        ]);
    }
}

// 줌 이벤트 리스너
map.getView().on('change:resolution', () => {
    applyHeatmapByZoom();
    applyHeatmapGradientByZoom();
});

// 초기 1회 적용
applyHeatmapByZoom();
applyHeatmapGradientByZoom();

// 초기 레이어 로드
initLayers();
