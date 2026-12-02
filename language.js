
/* ALTITUDE SOCIETY
   Central Language System */

(function () {

    const STORAGE_KEY = "altitude-language";
    const SUPPORTED_LANGUAGES = ["de", "en"];

    let currentLanguage = "de";
    let translations = {};

    try {
        const saved = localStorage.getItem(STORAGE_KEY);

        if (SUPPORTED_LANGUAGES.includes(saved)) {
            currentLanguage = saved;
        }
    } catch (error) {}

    document.documentElement.lang = currentLanguage;

    async function initialize() {

        try {
            const response = await fetch("translations.json");

            if (!response.ok) {
                throw new Error("Translations unavailable");
            }

            translations = await response.json();

        } catch (error) {
            console.warn("ALTITUDE: Translation file unavailable.");
        }

        createLanguageSwitch();
        applyLanguage();
    }

    function translate(key, fallback = "") {

        return translations[currentLanguage]?.[key]
            ?? translations.en?.[key]
            ?? fallback;
    }

    function applyLanguage() {

        document.documentElement.lang = currentLanguage;

        document.querySelectorAll("[data-i18n]")
            .forEach(element => {

                const key = element.dataset.i18n;

                element.textContent = translate(
                    key,
                    element.textContent
                );

            });

        document.querySelectorAll("[data-i18n-alt]")
            .forEach(element => {

                element.alt = translate(
                    element.dataset.i18nAlt,
                    element.alt
                );

            });

        document.querySelectorAll("[data-language]")
            .forEach(button => {

                const active =
                    button.dataset.language === currentLanguage;

                button.classList.toggle("active", active);

                button.setAttribute(
                    "aria-pressed",
                    String(active)
                );

            });

        document.dispatchEvent(
            new CustomEvent("altitude:languagechange", {
                detail: {
                    language: currentLanguage
                }
            })
        );
    }

    function setLanguage(language) {

        if (!SUPPORTED_LANGUAGES.includes(language)) {
            return;
        }

        currentLanguage = language;

        try {
            localStorage.setItem(STORAGE_KEY, language);
        } catch (error) {}

        applyLanguage();
    }

    function createLanguageSwitch() {

        if (document.querySelector(".language-switch")) {
            return;
        }

        const nav = document.querySelector("[data-navigation]");

        if (!nav) return;

        const container = document.createElement("div");

        container.className = "language-switch";

        SUPPORTED_LANGUAGES.forEach((language, index) => {

            if (index > 0) {

                const separator = document.createElement("span");

                separator.textContent = "/";
                separator.className = "language-separator";

                container.appendChild(separator);
            }

            const button = document.createElement("button");

            button.type = "button";
            button.textContent = language.toUpperCase();
            button.dataset.language = language;

            button.setAttribute(
                "aria-label",
                language === "de" ? "Deutsch" : "English"
            );

            button.addEventListener("click", () => {
                setLanguage(language);
            });

            container.appendChild(button);

        });

        nav.appendChild(container);

        const style = document.createElement("style");

        style.textContent = `
            .language-switch {
                display: inline-flex;
                align-items: center;
                gap: 8px;
                padding-left: 18px;
                border-left: 1px solid #ffffff30;
            }

            .language-switch button {
                background: transparent;
                border: none;
                border-bottom: 1px solid transparent;
                padding: 5px 0;
                color: #99978f;
                font-family: inherit;
                font-size: 10px;
                letter-spacing: 1.5px;
                cursor: pointer;
                transition: color .3s, border-color .3s;
            }

            .language-switch button.active {
                color: #c4ae85;
                border-bottom-color: #c4ae85;
            }

            .language-switch button:hover {
                color: #e7e1d7;
            }

            .language-separator {
                font-size: 10px;
                color: #77776f;
            }

            @media (max-width: 650px) {
                .language-switch {
                    padding-left: 8px;
                    gap: 5px;
                }

                .language-switch button {
                    font-size: 9px;
                }
            }
        `;

        document.head.appendChild(style);
    }

    window.AltitudeLanguage = {
        getLanguage: () => currentLanguage,
        setLanguage,
        translate,
        refresh: applyLanguage
    };

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            initialize
        );

    } else {
        initialize();
    }

})();
