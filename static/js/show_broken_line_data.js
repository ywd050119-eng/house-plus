function broken_line_chart(data) {

    var salaru_line = echarts.init(document.getElementById('broken_line'), 'infographic');
    window.addEventListener('resize', function () {
        salaru_line.resize();
    });

    var Data1 = data['3室2厅'];
    var Data2 = data['2室2厅'];
    var Data3 = data['2室1厅'];
    var Data4 = data['1室1厅'];

    echartsDate = [];
    for (var i = 0; i < data['date_li'].length; i++) {
        d = data['date_li'][i]
        echartsDate.push(d);
    }

    var option = {
        tooltip: {
            trigger: 'axis',
        },
        toolbox: {
            show: true,
            right: 10,
            feature: {
                saveAsImage: { title: '保存图片' },
                dataView: { readOnly: true, title: '数据视图' },
                magicType: { type: ['line', 'bar'], title: { line: '折线图', bar: '柱状图' } },
                restore: { title: '还原' }
            }
        },
        legend: {
            data: ['3室2厅', '2室2厅', '2室1厅', '1室1厅']
        },
        grid: {
            containLabel: true,
            left: '5%',
            right: '4%',
            bottom: '3%'
        },

        xAxis: {
            type: 'category',
            boundaryGap: false,
            data: echartsDate
        },
        yAxis: {
            type: 'value',
            name: '平均价格/元',
            nameLocation: 'center',
            nameGap: 30,
            axisLine:{show:true}
        },
        series: [

            {
                name: '3室2厅',
                type: 'line',
                data: Data1
            },
            {
                name: '2室2厅',
                type: 'line',
                data: Data2
            },
            {
                name: '2室1厅',
                type: 'line',
                data: Data3
            },
            {
                name: '1室1厅',
                type: 'line',
                data: Data4
            }
        ],
        dataZoom: [{
            type: 'inside',
            xAxisIndex: 0
        }, {
            type: 'slider',
            height: 18,
            bottom: 4,
            xAxisIndex: 0
        }]
    };

    salaru_line.setOption(option, true);
}
