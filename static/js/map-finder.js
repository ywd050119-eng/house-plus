(function () {
    var map = L.map('house-map', {
        // preferCanvas 提升大量圆点绘制性能；updateWhenIdle 减少拖拽时瓦片请求压力。
        zoomControl: true,
        preferCanvas: true,
        updateWhenIdle: true,
        updateWhenZooming: false
    }).setView([39.9042, 116.4074], 11);
    var markerLayer = L.layerGroup().addTo(map);
    var commuteLayer = L.layerGroup().addTo(map);
    var allHouses = [];
    var activeHouses = [];
    var markerMap = {};
    var commuteCenter = null;
    var urlParams = new URLSearchParams(window.location.search);
    // compare_ids 来自 AI 助手“地图对比”跳转，存在时地图只展示指定房源。
    var compareIds = urlParams.get('compare_ids') || '';
    var initialCommuteTarget = urlParams.get('commute_target') || '';
    var baseLayers = {
        // 二维底图使用中文矢量瓦片，国内访问速度通常比 OSM 原始瓦片更稳定。
        street: L.tileLayer('https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}', {
            subdomains: ['1', '2', '3', '4'],
            maxZoom: 18,
            minZoom: 3,
            keepBuffer: 1,
            attribution: '&copy; 高德地图'
        }),
        // 卫星底图用于观察小区周边环境和建筑密度。
        satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
            maxZoom: 18,
            keepBuffer: 1,
            attribution: 'Tiles &copy; Esri'
        })
    };
    var currentBaseLayer = baseLayers.street;

    currentBaseLayer.addTo(map);

    function number(value) {
        var parsed = parseFloat(String(value || '').replace(/,/g, ''));
        return Number.isFinite(parsed) ? parsed : 0;
    }

    function money(value) {
        return Math.round(number(value)).toLocaleString('zh-CN');
    }

    function escapeHtml(value) {
        return String(value || '').replace(/[&<>"']/g, function (char) {
            return {
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            }[char];
        });
    }

    function distanceMeters(a, b) {
        var radius = 6371000;
        var toRad = function (degree) { return degree * Math.PI / 180; };
        var dLat = toRad(b.lat - a.lat);
        var dLng = toRad(b.lng - a.lng);
        var lat1 = toRad(a.lat);
        var lat2 = toRad(b.lat);
        var value = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1) * Math.cos(lat2) *
            Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return radius * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
    }

    function buildParams() {
        // 地图接口参数来自左侧筛选表单；如果是 AI 跳转地图对比，
        // 则额外携带 compare_ids，后端只返回这些指定房源。
        var form = document.querySelector('#map-filter');
        var params = new URLSearchParams(new FormData(form));
        if (compareIds) {
            params.set('compare_ids', compareIds);
        }
        return params.toString();
    }

    function markerColor(house) {
        // 地图点位颜色规则：热点房源红色，普通房源蓝色。
        return house.is_hot ? '#d94830' : '#176b87';
    }

    function popupHtml(house) {
        return [
            '<div class="map-popup">',
            '<h3>' + escapeHtml(house.address || house.title || '房源') + '</h3>',
            '<strong>￥' + money(house.price) + '/月</strong>',
            '<p>' + escapeHtml(house.rooms || '') + ' · ' + escapeHtml(house.area || '-') + '㎡ · ' + escapeHtml(house.block || '') + '</p>',
            '<p>' + escapeHtml(house.traffic || '暂无交通信息') + '</p>',
            '<a href="' + house.url + '">查看详情</a>',
            '</div>'
        ].join('');
    }

    function applyCommuteFilter(houses) {
        // 通勤圈过滤：设置通勤中心后，只保留指定半径内的房源。
        if (!commuteCenter) {
            return houses;
        }
        var radius = number(document.querySelector('#commute-radius').value);
        return houses.filter(function (house) {
            return distanceMeters(commuteCenter, { lat: house.lat, lng: house.lng }) <= radius;
        });
    }

    function renderStats(summary, visibleCount) {
        document.querySelector('[data-map-total]').textContent = visibleCount;
        document.querySelector('[data-map-avg]').textContent = summary.avg_price || 0;
        document.querySelector('[data-map-blocks]').textContent = summary.block_count || 0;
        document.querySelector('#map-result-count').textContent = visibleCount + ' 套';
    }

    function renderMarkers(houses) {
        // 渲染地图点位：圆点大小随热度变化，颜色区分热点/普通。
        // 鼠标悬停显示房源名称，点击显示详情弹窗。
        markerLayer.clearLayers();
        markerMap = {};
        houses.forEach(function (house) {
            var marker = L.circleMarker([house.lat, house.lng], {
                radius: Math.max(7, Math.min(18, 7 + number(house.page_views) / 80)),
                color: '#fff',
                weight: 2,
                fillColor: markerColor(house),
                fillOpacity: 0.82
            }).bindPopup(popupHtml(house));
            marker.bindTooltip(escapeHtml(house.address || house.title || '房源'), {
                direction: 'top',
                offset: [0, -8],
                opacity: 0.95,
                sticky: true
            });
            marker.on('click', function () {
                setActiveCard(house.id);
            });
            marker.addTo(markerLayer);
            markerMap[house.id] = marker;
        });

        if (houses.length) {
            var bounds = L.latLngBounds(houses.map(function (house) {
                return [house.lat, house.lng];
            }));
            map.fitBounds(bounds.pad(0.14), { maxZoom: 13 });
        }
    }

    function renderList(houses) {
        // 渲染左侧可滚动房源列表，并与地图点位双向联动。
        var container = document.querySelector('#map-results');
        if (!houses.length) {
            container.innerHTML = '<div class="empty-state">没有找到符合条件的房源，试试放宽筛选或清除通勤圈。</div>';
            return;
        }
        container.innerHTML = houses.map(function (house) {
            return [
                '<article class="map-result-card" data-house-id="' + house.id + '">',
                '<h3>' + escapeHtml(house.address || house.title || '房源') + '</h3>',
                '<p>' + escapeHtml(house.region || '') + ' · ' + escapeHtml(house.block || '') + '</p>',
                '<div class="map-result-card__price">￥' + money(house.price) + '/月</div>',
                '<div class="map-result-card__meta">',
                '<span>' + escapeHtml(house.rooms || '-') + '</span>',
                '<span>' + escapeHtml(house.area || '-') + '㎡</span>',
                '<span>' + escapeHtml(house.rent_type || '租住') + '</span>',
                '<span>热度 ' + (house.page_views || 0) + '</span>',
                '</div>',
                '</article>'
            ].join('');
        }).join('');

        container.querySelectorAll('.map-result-card').forEach(function (card) {
            card.addEventListener('click', function () {
                var id = card.getAttribute('data-house-id');
                var marker = markerMap[id];
                if (marker) {
                    map.setView(marker.getLatLng(), 15);
                    marker.openPopup();
                    setActiveCard(id);
                }
            });
        });
    }

    function setActiveCard(id) {
        document.querySelectorAll('.map-result-card').forEach(function (card) {
            card.classList.toggle('is-active', String(card.getAttribute('data-house-id')) === String(id));
        });
    }

    function renderAll(summary) {
        // 地图统一渲染入口：统计、点位、左侧列表和 AI 候选房源同步都在这里完成。
        activeHouses = applyCommuteFilter(allHouses);
        renderStats(summary || {}, activeHouses.length);
        renderMarkers(activeHouses);
        renderList(activeHouses);
        if (window.AIHouseCompare) {
            window.AIHouseCompare.setCandidates(activeHouses);
        }
    }

    function fetchHouses() {
        // 从后端加载地图房源数据。接口返回 houses 和 summary 两部分。
        fetch('/api/map/houses?' + buildParams())
            .then(function (response) { return response.json(); })
            .then(function (data) {
                allHouses = data.houses || [];
                renderAll(data.summary);
            })
            .catch(function () {
                document.querySelector('#map-results').innerHTML = '<div class="empty-state">地图数据加载失败，请稍后重试。</div>';
            });
    }

    function drawCommuteCircle(latlng) {
        // 绘制通勤中心和半径圆，用于视觉化“通勤圈找房”。
        commuteLayer.clearLayers();
        var radius = number(document.querySelector('#commute-radius').value);
        L.marker(latlng).addTo(commuteLayer);
        L.circle(latlng, {
            radius: radius,
            color: '#176b87',
            fillColor: '#176b87',
            fillOpacity: 0.08,
            weight: 2
        }).addTo(commuteLayer);
        document.querySelector('#commute-status').textContent = '已设置 ' + (radius / 1000).toFixed(1) + ' 公里';
    }

    document.querySelector('#map-filter').addEventListener('submit', function (event) {
        event.preventDefault();
        compareIds = '';
        fetchHouses();
    });

    document.querySelectorAll('[data-map-style]').forEach(function (button) {
        button.addEventListener('click', function () {
            var style = button.getAttribute('data-map-style');
            if (!baseLayers[style] || currentBaseLayer === baseLayers[style]) {
                return;
            }
            map.removeLayer(currentBaseLayer);
            currentBaseLayer = baseLayers[style];
            currentBaseLayer.addTo(map);
            document.querySelectorAll('[data-map-style]').forEach(function (item) {
                item.classList.toggle('is-active', item === button);
            });
        });
    });

    document.querySelector('#commute-radius').addEventListener('change', function () {
        if (commuteCenter) {
            drawCommuteCircle(commuteCenter);
            renderAll({
                avg_price: allHouses.length ? Math.round(allHouses.reduce(function (sum, house) {
                    return sum + number(house.price);
                }, 0) / allHouses.length) : 0,
                block_count: new Set(allHouses.map(function (house) { return house.block; })).size
            });
        }
    });

    document.querySelector('#clear-commute').addEventListener('click', function () {
        commuteCenter = null;
        commuteLayer.clearLayers();
        document.querySelector('#commute-status').textContent = '点击地图设置通勤中心';
        renderAll({
            avg_price: allHouses.length ? Math.round(allHouses.reduce(function (sum, house) {
                return sum + number(house.price);
            }, 0) / allHouses.length) : 0,
            block_count: new Set(allHouses.map(function (house) { return house.block; })).size
        });
    });

    map.on('click', function (event) {
        commuteCenter = event.latlng;
        drawCommuteCircle(event.latlng);
        renderAll({
            avg_price: allHouses.length ? Math.round(allHouses.reduce(function (sum, house) {
                return sum + number(house.price);
            }, 0) / allHouses.length) : 0,
            block_count: new Set(allHouses.map(function (house) { return house.block; })).size
        });
    });

    if (initialCommuteTarget) {
        document.querySelector('#commute-status').textContent = '来自 AI：' + initialCommuteTarget;
    }
    if (compareIds) {
        document.querySelector('#map-result-count').textContent = 'AI 对比房源';
    }
    fetchHouses();
})();
