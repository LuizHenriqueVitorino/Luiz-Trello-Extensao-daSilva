function runCalculator() {
    removeOrphanPresentations();
    document.querySelectorAll('[data-testid="list"]').forEach(list => {
        const cardTexts = getVisibleCardTexts(list);
        const { totalPoints, totalHours } = calculatePointsAndHours(cardTexts);
        updateListHeader(list, totalPoints, totalHours);
    });
}

startDomObserver(runCalculator);
runCalculator();
