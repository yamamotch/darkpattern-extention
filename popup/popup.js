const button = document.getElementById("checkButton");
const status = document.getElementById("status");
const results = document.getElementById("results");

button.addEventListener("click", async () => {
    button.disabled = true;
    status.textContent = "ページを分析しています…";
    results.innerHTML = "";

    try {
        const [tab] = await chrome.tabs.query({
            active: true,
            currentWindow: true
        });

        // 分析用スクリプトをページに読み込む
        await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            files: [
                "detectors/scarcity.js",
                "detectors/urgency.js",
                "detectors/misleading-price.js",
                "detectors/hidden-cost.js",
                "detectors/checkbox.js",
                "content.js"
            ]
        });

        // ページ内の分析関数を実行
        const execution = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: () => {
                if (typeof window.__darkPatternAnalyze !== "function") {
                    return { findings: [], pageTitle: document.title, error: "分析処理を読み込めませんでした。" };
                }
                return window.__darkPatternAnalyze();
            }
        });

        const data = execution?.[0]?.result;
        if (!data) throw new Error("分析結果を取得できませんでした。");

        renderResults(data);
        status.textContent = `${data.findings.length}件を検出しました`;
    } catch (error) {
        status.textContent = "チェックできませんでした";
        results.innerHTML = `<p class="empty">${escapeHtml(error.message || "エラーが発生しました。")}</p>`;
    } finally {
        button.disabled = false;
    }
});

function renderResults(data) {
    if (data.error) {
        results.innerHTML =
            `<p class="empty">${escapeHtml(data.error)}</p>`;
        return;
    }

    if (!data.findings.length) {
        results.innerHTML =
            `<p class="empty">今回のルールでは、該当する表示は見つかりませんでした。</p>`;
        return;
    }

    results.innerHTML =
        `<p class="count">検出結果：${data.findings.length}件</p>` +
        data.findings.map(item => {
            const rows = [];

            if (item.method) {
                rows.push(`
                    <dt>検出方法</dt>
                    <dd>${escapeHtml(item.method)}</dd>
                `);
            }

            if (item.productName) {
                rows.push(`
                    <dt>対象商品</dt>
                    <dd>${escapeHtml(item.productName)}</dd>
                `);
            }

            const evidence = item.pageText || item.evidence;
            if (evidence) {
                rows.push(`
                    <dt>${item.pageText ? "ページ上の表示" : "検出内容"}</dt>
                    <dd>「${escapeHtml(evidence)}」</dd>
                `);
            }

            if (item.category === "在庫数と違う") {
                rows.push(`
                    <dt>ページ表示の数</dt>
                    <dd>${escapeHtml(item.displayedQuantity)}</dd>
                    <dt>JSON-LD在庫数</dt>
                    <dd>${escapeHtml(item.jsonLdQuantity)}</dd>
                `);
            }

            return `
                <article class="result">
                    <h2>${escapeHtml(item.category || "検出結果")}</h2>
                    <dl class="finding-details">
                        ${rows.join("")}
                    </dl>
                    <p class="result-reason">
                        ${escapeHtml(item.reason || "")}
                    </p>
                </article>
            `;
        }).join("");
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
}
// // ページの変化による再検出結果を受け取る
// chrome.runtime.onMessage.addListener((message) => {

//     if (message.type === "DARK_PATTERN_UPDATED") {
//         const data = message.data;

//         renderResults(data);

//         status.textContent = `${data.findings.length}件を検出しました`;
//     }
// });
