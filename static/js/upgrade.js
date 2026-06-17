(function () {
    function parseNumber(value) {
        // 租金、面积等字段可能带逗号或为空，计算前统一转为安全数字。
        var number = parseFloat(String(value || '').replace(/,/g, ''));
        return Number.isFinite(number) ? number : 0;
    }

    function formatMoney(value) {
        return Math.round(value).toLocaleString('zh-CN');
    }

    function bindRentCalculator() {
        // 详情页租房成本助手：根据月租、押金、服务费、额外支出和收入，
        // 计算首月准备金额、年成本、收入占比和每平方米租金。
        var calculator = document.querySelector('#rent-calculator');
        if (!calculator) {
            return;
        }

        var price = parseNumber(calculator.getAttribute('data-price'));
        var area = parseNumber(calculator.getAttribute('data-area'));
        var inputs = calculator.querySelectorAll('input, select');

        function update() {
            // 所有输入项变化后立即重新计算，保持结果实时反馈。
            var income = parseNumber(calculator.querySelector('[name="income"]').value);
            var depositMonths = parseNumber(calculator.querySelector('[name="deposit"]').value);
            var serviceRate = parseNumber(calculator.querySelector('[name="service"]').value) / 100;
            var monthlyExtra = parseNumber(calculator.querySelector('[name="extra"]').value);
            var firstPay = price * (1 + depositMonths) + price * serviceRate + monthlyExtra;
            var annual = price * 12 + monthlyExtra * 12 + price * serviceRate;
            var ratio = income ? (price + monthlyExtra) / income * 100 : 0;
            var sqm = area ? price / area : 0;

            calculator.querySelector('[data-first-pay]').textContent = '￥' + formatMoney(firstPay);
            calculator.querySelector('[data-annual]').textContent = '￥' + formatMoney(annual);
            calculator.querySelector('[data-ratio]').textContent = Math.round(ratio) + '%';
            calculator.querySelector('[data-sqm]').textContent = '￥' + formatMoney(sqm);
        }

        inputs.forEach(function (input) {
            input.addEventListener('input', update);
            input.addEventListener('change', update);
        });
        update();
    }

    document.addEventListener('DOMContentLoaded', bindRentCalculator);
})();
