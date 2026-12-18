// 初期状態でチェック済みのチェックボックスを検出する。
function detectCheckbox() {
    const state = window.__checkboxDetectorState ||= {
        initialChecked: new WeakMap(),
        userInteracted: new WeakSet(),
        listenersInstalled: false
    };

    // ユーザー操作の対象となったチェックボックスを取得する。
    function getCheckboxFromTarget(target) {
        if (!(target instanceof Element)) return null;

        if (
            target.matches('input[type="checkbox"], [role="checkbox"]')
        ) {
            return target;
        }

        const label = target.closest("label");
        if (!label) return null;

        if (label.control) {
            return label.control;
        }

        return label.querySelector(
            'input[type="checkbox"], [role="checkbox"]'
        );
    }

    // ユーザー操作でチェックされた要素を記録する。
    if (!state.listenersInstalled) {
        const markUserInteraction = event => {
            const checkbox = getCheckboxFromTarget(event.target);

            if (checkbox) {
                state.userInteracted.add(checkbox);
            }
        };

        document.addEventListener("click", markUserInteraction, true);
        document.addEventListener("input", markUserInteraction, true);
        document.addEventListener("change", markUserInteraction, true);

        state.listenersInstalled = true;
    }

    const findings = [];
    const checkboxes = document.querySelectorAll(
        'input[type="checkbox"], [role="checkbox"]'
    );

    for (const checkbox of checkboxes) {
        const isNativeCheckbox =
            checkbox instanceof HTMLInputElement &&
            checkbox.type === "checkbox";

        const label =
            (isNativeCheckbox && checkbox.labels?.[0]) ||
            checkbox.closest("label");

        // inputが非表示でも、対応するlabelが表示されていれば対象にする。
        const visibleElement = label || checkbox;
        const style = getComputedStyle(visibleElement);

        if (
            style.display === "none" ||
            style.visibility === "hidden" ||
            style.opacity === "0" ||
            visibleElement.getClientRects().length === 0
        ) {
            continue;
        }

        const isChecked = isNativeCheckbox
            ? checkbox.checked
            : checkbox.getAttribute("aria-checked") === "true";

        // 初めて見つけた時点の状態を保存する。
        if (!state.initialChecked.has(checkbox)) {
            const wasUserInteracted = state.userInteracted.has(checkbox);

            const wasInitiallyChecked = isNativeCheckbox
                ? checkbox.defaultChecked ||
                (isChecked && !wasUserInteracted)
                : isChecked && !wasUserInteracted;

            state.initialChecked.set(
                checkbox,
                wasInitiallyChecked
            );
        }

        // 初めて見つけた時点で未チェックだった要素は対象外。
        if (!state.initialChecked.get(checkbox)) continue;

        const labelText = label?.textContent
            .trim()
            .replace(/\s+/g, " ");

        const accessibleName =
            checkbox.getAttribute("aria-label") ||
            checkbox.getAttribute("name") ||
            checkbox.id;

        findings.push({
            category: "事前選択チェックボックス",
            method: "初期状態でチェック済み",
            pageText:
                labelText ||
                accessibleName ||
                "説明テキストを特定できません",
            reason:
                "チェックボックスが初期状態で選択されています。ユーザーが明示的に選んでいない場合も、選択された状態で送信される可能性があります。"
        });
    }

    return findings;
}