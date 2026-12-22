const METRIC_PATTERNS = {
    points: /\((\d+(?:[.,]\d+)?)\)/,
    hours: /\[(\d+(?:[.,]\d+)?)\]/
};

function metricNumber(value) {
    return Number(value.replace(',', '.'));
}

function parseCardMetrics(text) {
    const points = text.match(METRIC_PATTERNS.points);
    const hours = text.match(METRIC_PATTERNS.hours);
    return {
        points: points ? metricNumber(points[1]) : 0,
        hours: hours ? metricNumber(hours[1]) : 0,
        hasMetrics: Boolean(points || hours)
    };
}

function calculatePointsAndHours(cardTexts) {
    let totalPoints = 0;
    let totalHours = 0;
    let pointsDecimals = 0;
    let hoursDecimals = 0;

    for (const text of cardTexts) {
        const points = text.match(METRIC_PATTERNS.points);
        const hours = text.match(METRIC_PATTERNS.hours);
        if (points) {
            totalPoints += metricNumber(points[1]);
            pointsDecimals = Math.max(pointsDecimals, (points[1].split(/[.,]/)[1] || '').length);
        }
        if (hours) {
            totalHours += metricNumber(hours[1]);
            hoursDecimals = Math.max(hoursDecimals, (hours[1].split(/[.,]/)[1] || '').length);
        }
    }

    // toFixed supports at most 100 decimal places.
    const round = (value, decimals) => Number(value.toFixed(Math.min(decimals, 100)));
    return {
        totalPoints: round(totalPoints, pointsDecimals),
        totalHours: round(totalHours, hoursDecimals)
    };
}
