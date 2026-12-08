const languageSwitch = document.querySelector("#language-switch");

function siteLanguage() {
    return document.documentElement.lang;
}

function siteText(english, chinese) {
    return siteLanguage() === "zh-CN" ? chinese : english;
}

function siteLabel(element, english, chinese) {
    element.dataset.en = english;
    element.dataset.zh = chinese;
    element.textContent = siteText(english, chinese);
}

function applySiteLanguage(language) {
    document.documentElement.lang = language;
    languageSwitch.setAttribute("aria-checked", String(language === "zh-CN"));

    for (const element of document.querySelectorAll("[data-zh]")) {
        element.dataset.en ??= element.textContent;
        element.textContent = siteText(element.dataset.en, element.dataset.zh);
    }

    for (const attribute of ["aria-label", "placeholder", "title"]) {
        const english = "data-en-" + attribute;
        const chinese = "data-zh-" + attribute;
        for (const element of document.querySelectorAll("[" + chinese + "]")) {
            if (!element.hasAttribute(english)) element.setAttribute(english, element.getAttribute(attribute));
            element.setAttribute(attribute, siteText(element.getAttribute(english), element.getAttribute(chinese)));
        }
    }

    document.dispatchEvent(new Event("site-language-change"));
}

languageSwitch.addEventListener("click", () => {
    const language = siteText("zh-CN", "en");
    applySiteLanguage(language);
    try { localStorage.setItem("site-language", language); } catch {}
});

let savedLanguage;
try { savedLanguage = localStorage.getItem("site-language"); } catch {}
applySiteLanguage(savedLanguage === "zh-CN" ? "zh-CN" : "en");
