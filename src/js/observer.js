function startDomObserver(callback) {
    let scheduled = false;
    const observer = new MutationObserver(() => {
        if (scheduled) return;
        scheduled = true;
        setTimeout(() => {
            scheduled = false;
            callback();
        }, 150);
    });

    observer.observe(document.body, {
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['class', 'style', 'hidden', 'aria-hidden'],
        subtree: true
    });
    return observer;
}
