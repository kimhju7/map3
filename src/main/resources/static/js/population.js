let populationRiskLayer = null;

/* ===============================
   ✔ 정규화
================================ */
// 각 값(pop, cctv, police, street)을 0~1로 맞춰줌

function normalize(val, min, max) {
    if (max - min === 0) return 0;
    return (val - min) / (max - min);
}

/* ===============================
   ✔ 동 이름 정제
================================ */
function cleanDong(dong) {
    if (!dong) return null;
    return dong.toString().replace(/\s+/g, "").trim();
}

/* ===============================
   ✔ DB 로드
================================ */
async function loadDB(type) {
    const res = await fetch(`/api/data/${type}`);
    const data = await res.json();

    return data.map(d => {
        let lon = null, lat = null, dong = null, pop = 0;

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
            dong = d.dong || d.행정동;
            pop = parseInt(d["인구수_계"] || d.total_population || 0);
        }

        dong = cleanDong(dong);

        if (!dong) return null;

        if (type !== "population") {
            if (isNaN(lon) || isNaN(lat)) return null;
        }

        return { lon, lat, dong, pop };
    }).filter(Boolean);
}

/* ===============================
   ✔ 통합 Heatmap 생성
================================ */
async function createIntegratedRiskHeatmap() {

    const [cctv, police, streetlight, population] = await Promise.all([
        loadDB("cctv"),
        loadDB("police"),
        loadDB("streetlight"),
        loadDB("population")
    ]);

    // console.log("CCTV:", cctv.length);
    // console.log("Police:", police.length);
    // console.log("Streetlight:", streetlight.length);
    console.log("Population:", population.length);

    /* ===============================
       ✔ 동 기준 집계
    ================================ */
    const dongMap = {};

    function collect(list, type) {
        list.forEach(d => {
            if (!dongMap[d.dong]) {
                dongMap[d.dong] = {
                    dong: d.dong,
                    sumLon: 0,
                    sumLat: 0,
                    coordCount: 0,
                    cctv: 0,
                    police: 0,
                    street: 0,
                    pop: 0
                };
            }

            if (!isNaN(d.lon) && !isNaN(d.lat)) {
                dongMap[d.dong].sumLon += d.lon;
                dongMap[d.dong].sumLat += d.lat;
                dongMap[d.dong].coordCount++;
            }

            if (type === "cctv") dongMap[d.dong].cctv++;
            if (type === "police") dongMap[d.dong].police++;
            if (type === "streetlight") dongMap[d.dong].street++;
            if (type === "population") dongMap[d.dong].pop += d.pop;
        });
    }

    collect(cctv, "cctv");
    collect(police, "police");
    collect(streetlight, "streetlight");
    collect(population, "population");

    const dongList = Object.values(dongMap)
        .filter(d => d.coordCount > 0)
        .map(d => ({
            dong: d.dong,
            lon: d.sumLon / d.coordCount,
            lat: d.sumLat / d.coordCount,
            cctv: d.cctv,
            police: d.police,
            street: d.street,
            pop: d.pop
        }));

    console.log("동 개수:", dongList.length);

    console.table(dongList);

    /* ===============================
       ✔ 정규화
    ================================ */
    const popArr = dongList.map(d => d.pop);
    const cctvArr = dongList.map(d => d.cctv);
    const policeArr = dongList.map(d => d.police);
    const streetArr = dongList.map(d => d.street);

    const minPop = Math.min(...popArr), maxPop = Math.max(...popArr);
    const minC = Math.min(...cctvArr), maxC = Math.max(...cctvArr);
    const minP = Math.min(...policeArr), maxP = Math.max(...policeArr);
    const minS = Math.min(...streetArr), maxS = Math.max(...streetArr);

    /* ===============================
       ✔ Feature 생성
    ================================ */
    const features = dongList.map(d => {

        const popScore = normalize(d.pop, minPop, maxPop);
        const cctvScore = 1 - normalize(d.cctv, minC, maxC);
        const policeScore = 1 - normalize(d.police, minP, maxP);
        const streetScore = 1 - normalize(d.street, minS, maxS);

        // ✅ 2기준 가중치 계산
        const finalRiskRaw =
            popScore * 1 +
            cctvScore * (1 / 3) +
            policeScore * (1 / 3) +
            streetScore * (1 / 3);

        // ✅ Heatmap용 스케일 보정
        const finalRisk = normalize(finalRiskRaw, 0, 2);

        return new ol.Feature({
            geometry: new ol.geom.Point(
                ol.proj.fromLonLat([d.lon, d.lat])
            ),
            weight: finalRisk,
            dong: d.dong,
            risk: finalRiskRaw,   // 실제 위험값은 Raw로 보관
            pop: d.pop,
            cctv: d.cctv,
            police: d.police,
            street: d.street
        });
    });

    console.log("Heatmap Feature:", features.length);

    return new ol.layer.Heatmap({
        source: new ol.source.Vector({ features }),
        radius: 45,
        blur: 65,
        zIndex: 10,
        visible: false
    });
}

/* ===============================
   ✔ 줌 대응
================================ */
function updatePopulationHeatmapByZoom() {
    if (!populationRiskLayer) return;

    const zoom = map.getView().getZoom();
    let radius, blur;

    if (zoom <= 12) { radius = 25; blur = 35; }
    else if (zoom <= 14) { radius = 40; blur = 55; }
    else if (zoom <= 16) { radius = 65; blur = 85; }
    else { radius = 90; blur = 110; }

    populationRiskLayer.setRadius(radius);
    populationRiskLayer.setBlur(blur);
}

/* ===============================
   ✔ 토글
================================ */
window.togglePopulationRisk = async function (isChecked) {

    if (!populationRiskLayer) {
        populationRiskLayer = await createIntegratedRiskHeatmap();
        map.addLayer(populationRiskLayer);

        map.getView().on("change:resolution", () => {
            updatePopulationHeatmapByZoom();
        });

        updatePopulationHeatmapByZoom();
    }

    populationRiskLayer.setVisible(isChecked);
};