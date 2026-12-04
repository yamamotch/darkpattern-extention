(() => {
    window.__darkPatternAnalyze = function () {
        const findings = [
            ...detectScarcity(),
            ...detectUrgency(),
            ...detectMisleadingPrice(),
            ...detectHiddenCost()
        ];

        return {
            pageTitle: document.title,
            findings
        };
    };
})();