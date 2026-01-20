// 1️⃣ VWorld 지도 생성
const map = new vw.ol3.Map("map", {
    basemapType: vw.ol3.BasemapType.GRAPHIC,
    controlDensity: vw.ol3.DensityType.BASIC,
    interactionDensity: vw.ol3.DensityType.BASIC,
    controlsAutoArrange: true,
    initPosition: vw.ol3.CameraPosition
});


const pointLayers = {};
let heatmapLayer = null;

// 포인트 스타일
function pointStyle(color, radius) {
    return new ol.style.Style({
        image: new ol.style.Circle({
            radius,
            fill: new ol.style.Fill({ color }),
            stroke: new ol.style.Stroke({ color: "#ffffff", width: 1 })
        })
    });
}

// 2️⃣ DB 데이터 로드 (성남 필터 로직 포함)
async function loadDBData(type) {
    try {
        const res = await fetch(`/api/data/${type}`);
        const data = await res.json();

        return data.map(d => {
            let lon, lat, isSeongnam = true;

            if (type === "police") {
                lon = parseFloat(d.X || d.x);
                lat = parseFloat(d.Y || d.y);
                // police.csv의 A7(관할경찰서명) 또는 A11(도로명주소)에 '성남' 확인
                const addr = d.A7 || d.A11 || "";
                isSeongnam = addr.includes("경기도 성남시");
            } else if (type === "cctv") {
                lon = parseFloat(d.경도 || d.longitude);
                lat = parseFloat(d.위도 || d.latitude);
            } else if (type === "streetlight") {
                lon = parseFloat(d.longitude || d.Longitude);
                lat = parseFloat(d.latitude || d.Latitude);
            }

            return (isNaN(lon) || isNaN(lat)) ? null : { lon, lat, isSeongnam };
        }).filter(Boolean);
    } catch (e) {
        console.error(type + " 로드 실패", e);
        return [];
    }
}

// 3️⃣ 보조 함수들 (레이어 생성 및 UI 업데이트)
function createVectorLayer(data, color, radius) {
    const features = data.map(d => new ol.Feature({
        geometry: new ol.geom.Point(ol.proj.fromLonLat([d.lon, d.lat]))
    }));
    return new ol.layer.Vector({
        source: new ol.source.Vector({ features }),
        style: new ol.style.Style({
            image: new ol.style.Circle({
                radius,
                fill: new ol.style.Fill({ color }),
                stroke: new ol.style.Stroke({ color: "#fff", width: 1 })
            })
        }),
        zIndex: 20
    });
}

function updateCountDisplay(c, p, s) {
    const setInner = (id, val) => { if(document.getElementById(id)) document.getElementById(id).innerText = val.toLocaleString() + "개"; };
    setInner("cctv-count", c);
    setInner("police-count", p);
    setInner("streetlight-count", s);
}

// 4️⃣ 초기화 실행
async function initLayers() {
    const [cctv, police, street] = await Promise.all([
        loadDBData("cctv"), loadDBData("police"), loadDBData("streetlight")
    ]);

    updateCountDisplay(cctv.length, police.length, street.length);

    // 점 레이어 (전국 police 포함)
    pointLayers.cctv = createVectorLayer(cctv, "rgba(255,0,0,0.7)", 6);
    pointLayers.police = createVectorLayer(police, "rgba(0,0,255,0.7)", 7);
    pointLayers.streetlight = createVectorLayer(street, "rgba(255,165,0,0.7)", 5);
    Object.values(pointLayers).forEach(l => map.addLayer(l));

    // 히트맵 (police 중 성남 데이터만 필터링)
    const heatData = [...cctv, ...police.filter(p => p.isSeongnam), ...street];
    heatmapLayer = new ol.layer.Heatmap({
        source: new ol.source.Vector({
            features: heatData.map(d => new ol.Feature({ geometry: new ol.geom.Point(ol.proj.fromLonLat([d.lon, d.lat])) }))
        }),
        blur: 40, radius: 25, opacity: 0.7, zIndex: 10, visible: false,
        gradient: ['rgba(255,0,0,0)', '#ff0000', '#00ff00', '#0000ff']
    });
    map.addLayer(heatmapLayer);
}

// 5️⃣ 컨트롤 함수 (체크박스용)
function togglePointLayer(name, isChecked) {
    if (pointLayers[name]) pointLayers[name].setVisible(isChecked);
}

function toggleHeatmap() {
    if (heatmapLayer) heatmapLayer.setVisible(!heatmapLayer.getVisible());
}

// 6️⃣ 검색 기능
const markerSource = new ol.source.Vector();
map.addLayer(new ol.layer.Vector({ source: markerSource, zIndex: 100 }));

function search() {
    const kw = document.getElementById("keyword").value;
    if (!kw) return;
    fetch(`https://api.vworld.kr/req/search?service=search&request=search&remoteAddress=localhost&resType=json&query=${encodeURIComponent(kw)}&type=place&format=json&key=88D8216B-D2D1-3612-9E2C-DCA234D963AC`)
        .then(res => res.json()).then(data => {
        if (data.status === "OK") {
            const p = data.response.result.items[0].point;
            const pos = ol.proj.fromLonLat([parseFloat(p.x), parseFloat(p.y)]);
            markerSource.clear();
            markerSource.addFeature(new ol.Feature({ geometry: new ol.geom.Point(pos) }));
            map.getView().animate({ center: pos, zoom: 16 });
        }
    });
}

document.getElementById("keyword").addEventListener("keydown", e => e.key === "Enter" && search());


initLayers();
