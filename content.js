(() => {
    let observer = null;
    let timer = null;

    // ページ内のダークパターンをまとめて検出
    function runAnalysis() {
        const findings = [
            ...detectScarcity(),
            ...detectUrgency(),
            ...detectMisleadingPrice(),
            ...detectHiddenCost(),
            ...detectCheckbox()
        ];

        return {
            pageTitle: document.title,
            findings
        };
    }

    // DOMの変化を監視
    function startMonitoring() {

        // 二重起動を防止
        if (observer) return;

        observer = new MutationObserver(() => {

            // 連続した変更をまとめて処理
            clearTimeout(timer);

            timer = setTimeout(() => {

                const data = runAnalysis();

                // 拡張機能のポップアップに変更を通知
                chrome.runtime.sendMessage({
                    type: "DARK_PATTERN_UPDATED",
                    data: data
                }).catch(() => { });

            }, 300);
        });

        observer.observe(document.documentElement, {
            childList: true,
            subtree: true,
            characterData: true,
            attributes: true,
            attributeFilter: [
                "class",
                "style",
                "hidden",
                "aria-hidden"
            ]
        });
    }

    // ポップアップから呼び出す分析関数
    window.__darkPatternAnalyze = function () {
        startMonitoring();
        return runAnalysis();
    };

})();