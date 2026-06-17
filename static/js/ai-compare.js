(function () {
    var state = {
        // AI 悬浮窗的运行状态集中存储在 state 中，便于拖动、缩放、
        // 最小化、候选房源选择等交互共享状态。
        candidates: [],
        selected: new Set(),
        minimized: true,
        dragging: false,
        moved: false,
        dragStartX: 0,
        dragStartY: 0,
        offsetX: 0,
        offsetY: 0,
        resizingMessages: false,
        messageStartY: 0,
        messageStartHeight: 0
    };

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

    function parseHouse(element) {
        try {
            return JSON.parse(element.getAttribute('data-house') || '{}');
        } catch (error) {
            return {};
        }
    }

    function isSummaryMode() {
        // 详情页 body 会设置 data-ai-mode="summary"。
        // 该模式下 AI 助手总结当前房源，而不是要求用户选择多套房源对比。
        return document.body.getAttribute('data-ai-mode') === 'summary';
    }

    function uniqueHouses(houses) {
        var seen = {};
        return houses.filter(function (house) {
            if (!house || !house.id || seen[house.id]) {
                return false;
            }
            seen[house.id] = true;
            return true;
        });
    }

    function collectCandidates() {
        // 页面中带有 .ai-house-source 的元素都会被识别为可供 AI 使用的房源数据源。
        // 首页/列表/搜索/个人中心是多房源候选；详情页是当前房源候选。
        var pageHouses = Array.prototype.map.call(document.querySelectorAll('.ai-house-source'), parseHouse);
        setCandidates(pageHouses, false);
        document.querySelectorAll('button.ai-house-source').forEach(function (button) {
            button.addEventListener('click', function () {
                openWidget();
            });
        });
    }

    function setCandidates(houses, replace) {
        var merged = replace ? houses : state.candidates.concat(houses || []);
        state.candidates = uniqueHouses(merged).slice(0, 80);
        if (isSummaryMode() && state.candidates[0]) {
            state.selected = new Set([String(state.candidates[0].id)]);
        }
        renderCandidates();
    }

    function selectedHouses() {
        return state.candidates.filter(function (house) {
            return state.selected.has(String(house.id));
        });
    }

    function openWidget() {
        var widget = document.querySelector('.ai-compare-widget');
        if (!widget) {
            return;
        }
        state.minimized = false;
        state.moved = false;
        widget.classList.remove('is-minimized');
    }

    function buildBackButton() {
        // 全站返回按钮是固定悬浮控件，不占用页面布局空间。
        // 优先执行浏览器历史返回；没有历史记录时回到首页。
        if (document.querySelector('.global-back-button')) {
            return;
        }
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'global-back-button';
        button.innerHTML = '<i class="fa fa-arrow-left" aria-hidden="true"></i><span>返回</span>';
        button.addEventListener('click', function () {
            if (window.history.length > 1) {
                window.history.back();
            } else {
                window.location.href = '/';
            }
        });
        document.body.appendChild(button);
    }

    function buildWidget() {
        // 构建 AI 对话悬浮窗。根据页面模式自动切换为：
        // 1. 多房源对比模式；2. 单房源总结模式。
        if (document.querySelector('.ai-compare-widget')) {
            return;
        }
        var summary = isSummaryMode();
        var title = summary ? 'AI 房源总结' : 'AI 房源对比';
        var subtitle = summary ? '总结当前房源优缺点' : '选择房源后开始分析';
        var intro = summary
            ? '我可以根据当前房源信息，结合你的通勤地点和偏好，总结这套房的优点、缺点、风险和适合人群。'
            : '我可以帮你比较多个房源的租金、面积、通勤便利、交通风险和综合推荐。先在下方勾选房源。';
        var sendText = summary ? 'AI 总结当前房源' : 'AI 对比选中房源';
        var mapText = summary ? '地图查看当前房源' : '地图对比选中房源';
        var widget = document.createElement('section');
        widget.className = 'ai-compare-widget is-minimized';
        widget.innerHTML = [
            '<div class="ai-compare-widget__head" data-ai-drag-handle>',
            '<div class="ai-compare-widget__title"><strong>' + title + '</strong><span>' + subtitle + '</span></div>',
            '<div class="ai-compare-widget__ball"><i class="fa fa-comments" aria-hidden="true"></i></div>',
            '<button type="button" data-ai-minimize aria-label="最小化"><i class="fa fa-minus" aria-hidden="true"></i></button>',
            '</div>',
            '<div class="ai-compare-widget__body">',
            '<div class="ai-compare-widget__messages" data-ai-messages>',
            '<div class="ai-message ai-message--assistant">' + intro + '</div>',
            '</div>',
            '<div class="ai-message-resizer" data-ai-message-resizer title="拖动调整聊天区域高度"></div>',
            '<div class="ai-compare-widget__selector" data-ai-candidates></div>',
            '<label class="ai-compare-widget__field"><span>通勤目的地</span><input type="text" data-ai-commute placeholder="例如：国贸 / 中关村 / 公司地址"></label>',
            '<label class="ai-compare-widget__field"><span>额外关注</span><textarea data-ai-question rows="2" placeholder="例如：更看重安静、近地铁、生活便利"></textarea></label>',
            '<button type="button" class="ai-compare-widget__map" data-ai-map><i class="fa fa-map-marker" aria-hidden="true"></i> ' + mapText + '</button>',
            '<button type="button" class="ai-compare-widget__send" data-ai-send><i class="fa fa-paper-plane" aria-hidden="true"></i> ' + sendText + '</button>',
            '</div>'
        ].join('');
        document.body.appendChild(widget);
        bindWidget(widget);
    }

    function bindWidget(widget) {
        // 绑定悬浮窗主体交互：最小化、恢复、拖动、发送 AI 请求、地图跳转。
        widget.querySelector('[data-ai-minimize]').addEventListener('click', function () {
            state.minimized = !state.minimized;
            widget.classList.toggle('is-minimized', state.minimized);
        });

        widget.addEventListener('click', function (event) {
            if (!state.minimized || state.dragging || state.moved || event.target.closest('button')) {
                state.moved = false;
                return;
            }
            openWidget();
        });

        widget.querySelector('[data-ai-send]').addEventListener('click', sendCompare);
        widget.querySelector('[data-ai-map]').addEventListener('click', jumpToMapCompare);
        bindMessageResizer(widget);

        var handle = widget.querySelector('[data-ai-drag-handle]');
        handle.addEventListener('mousedown', function (event) {
            if (event.target.closest('button')) {
                return;
            }
            state.dragging = true;
            state.moved = false;
            state.dragStartX = event.clientX;
            state.dragStartY = event.clientY;
            var rect = widget.getBoundingClientRect();
            state.offsetX = event.clientX - rect.left;
            state.offsetY = event.clientY - rect.top;
            widget.classList.add('is-dragging');
        });

        document.addEventListener('mousemove', function (event) {
            if (!state.dragging) {
                return;
            }
            if (!state.moved) {
                var distanceX = event.clientX - state.dragStartX;
                var distanceY = event.clientY - state.dragStartY;
                state.moved = Math.sqrt(distanceX * distanceX + distanceY * distanceY) > 5;
            }
            if (!state.moved) {
                return;
            }
            var maxLeft = window.innerWidth - widget.offsetWidth - 8;
            var maxTop = window.innerHeight - widget.offsetHeight - 8;
            var left = Math.max(8, Math.min(maxLeft, event.clientX - state.offsetX));
            var top = Math.max(72, Math.min(maxTop, event.clientY - state.offsetY));
            widget.style.left = left + 'px';
            widget.style.top = top + 'px';
            widget.style.right = 'auto';
            widget.style.bottom = 'auto';
        });

        document.addEventListener('mouseup', function () {
            state.dragging = false;
            state.resizingMessages = false;
            widget.classList.remove('is-dragging');
            widget.classList.remove('is-resizing-messages');
        });
    }

    function bindMessageResizer(widget) {
        // 聊天消息区高度调节：用户拖动横向把手即可调整消息区高度。
        // 调整结果保存在 localStorage 中，下次打开页面会自动恢复。
        var messages = widget.querySelector('[data-ai-messages]');
        var handle = widget.querySelector('[data-ai-message-resizer]');
        var savedHeight = localStorage.getItem('aiCompareMessageHeight');
        if (savedHeight) {
            messages.style.maxHeight = savedHeight + 'px';
            messages.style.height = savedHeight + 'px';
        }

        handle.addEventListener('mousedown', function (event) {
            event.preventDefault();
            event.stopPropagation();
            state.resizingMessages = true;
            state.messageStartY = event.clientY;
            state.messageStartHeight = messages.getBoundingClientRect().height;
            widget.classList.add('is-resizing-messages');
        });

        document.addEventListener('mousemove', function (event) {
            if (!state.resizingMessages) {
                return;
            }
            var nextHeight = state.messageStartHeight + (event.clientY - state.messageStartY);
            nextHeight = Math.max(110, Math.min(420, nextHeight));
            messages.style.maxHeight = nextHeight + 'px';
            messages.style.height = nextHeight + 'px';
            localStorage.setItem('aiCompareMessageHeight', String(Math.round(nextHeight)));
        });
    }

    function renderCandidates() {
        // 渲染 AI 可处理的房源列表。
        // 总结模式只展示当前房源；对比模式展示复选框供用户选择多套房源。
        var container = document.querySelector('[data-ai-candidates]');
        if (!container) {
            return;
        }
        if (!state.candidates.length) {
            container.innerHTML = '<div class="ai-empty">' + (isSummaryMode() ? '未读取到当前房源信息。' : '当前页面暂无可对比房源。') + '</div>';
            return;
        }
        if (isSummaryMode()) {
            var current = state.candidates[0];
            container.innerHTML = [
                '<div class="ai-house-option ai-house-option--summary">',
                '<span>',
                '<strong>' + escapeHtml(current.address || current.title || '当前房源') + '</strong>',
                '<small>￥' + escapeHtml(current.price || '-') + ' / ' + escapeHtml(current.area || '-') + '㎡ / ' + escapeHtml(current.rooms || '-') + '</small>',
                '</span>',
                '</div>'
            ].join('');
            return;
        }
        container.innerHTML = state.candidates.map(function (house) {
            var id = String(house.id);
            var checked = state.selected.has(id) ? ' checked' : '';
            return [
                '<label class="ai-house-option">',
                '<input type="checkbox" value="' + escapeHtml(id) + '"' + checked + '>',
                '<span>',
                '<strong>' + escapeHtml(house.address || house.title || '房源') + '</strong>',
                '<small>￥' + escapeHtml(house.price || '-') + ' / ' + escapeHtml(house.area || '-') + '㎡ / ' + escapeHtml(house.rooms || '-') + '</small>',
                '</span>',
                '</label>'
            ].join('');
        }).join('');
        container.querySelectorAll('input[type="checkbox"]').forEach(function (input) {
            input.addEventListener('change', function () {
                if (input.checked) {
                    state.selected.add(String(input.value));
                } else {
                    state.selected.delete(String(input.value));
                }
            });
        });
    }

    function addMessage(role, text) {
        var messages = document.querySelector('[data-ai-messages]');
        var div = document.createElement('div');
        div.className = 'ai-message ai-message--' + role;
        div.textContent = text;
        messages.appendChild(div);
        messages.scrollTop = messages.scrollHeight;
        return div;
    }

    function sendCompare() {
        // 发送 AI 请求：
        // summary 模式发送 1 套房源给后端总结；
        // compare 模式发送多套房源给后端对比。
        var summary = isSummaryMode();
        var houses = summary ? state.candidates.slice(0, 1) : selectedHouses();
        if (summary && !houses.length) {
            addMessage('assistant', '我还没有读取到当前房源信息，暂时无法总结。');
            return;
        }
        if (!summary && houses.length < 2) {
            addMessage('assistant', '请至少勾选 2 套房源，我才能做有效对比。');
            return;
        }
        var commuteTarget = document.querySelector('[data-ai-commute]').value.trim();
        var question = document.querySelector('[data-ai-question]').value.trim();
        addMessage(
            'user',
            summary
                ? '请总结当前房源' + (commuteTarget ? '，通勤目的地：' + commuteTarget : '') + '。'
                : '请对比 ' + houses.length + ' 套房源' + (commuteTarget ? '，通勤目的地：' + commuteTarget : '') + '。'
        );
        var loading = addMessage('assistant', summary ? '正在总结当前房源，请稍等...' : '正在调用 AI 分析房源，请稍等...');

        fetch('/api/ai/compare', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                houses: houses,
                commute_target: commuteTarget,
                question: question,
                mode: summary ? 'summary' : 'compare'
            })
        }).then(function (response) {
            return response.json().then(function (data) {
                if (!response.ok) {
                    throw new Error(data.message || 'AI 对比失败');
                }
                return data;
            });
        }).then(function (data) {
            loading.textContent = data.message || 'AI 未返回内容。';
        }).catch(function (error) {
            loading.textContent = error.message || 'AI 对比失败，请稍后重试。';
        });
    }

    function jumpToMapCompare() {
        // AI 助手的地图快捷跳转：
        // 对比模式携带多个房源 ID 进入地图页；
        // 总结模式携带当前房源 ID 进入地图页查看位置。
        var summary = isSummaryMode();
        var houses = summary ? state.candidates.slice(0, 1) : selectedHouses();
        if (summary && !houses.length) {
            addMessage('assistant', '我还没有读取到当前房源，暂时不能跳转地图。');
            return;
        }
        if (!summary && houses.length < 2) {
            addMessage('assistant', '请至少勾选 2 套房源，再进入地图对比。');
            return;
        }
        var ids = houses.map(function (house) {
            return house.id;
        }).join(',');
        var commuteTarget = document.querySelector('[data-ai-commute]').value.trim();
        var params = new URLSearchParams();
        params.set('compare_ids', ids);
        if (commuteTarget) {
            params.set('commute_target', commuteTarget);
        }
        window.location.href = '/map?' + params.toString();
    }

    window.AIHouseCompare = {
        setCandidates: function (houses) {
            setCandidates(houses || [], true);
        },
        addCandidates: function (houses) {
            setCandidates(houses || [], false);
        }
    };

    document.addEventListener('DOMContentLoaded', function () {
        buildBackButton();
        buildWidget();
        collectCandidates();
    });
})();
