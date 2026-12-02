
(() => {

    "use strict";

    const VERSION = "20261203integration";

    const navigation = [
        {
            key: "nav.society",
            name: "Die Gesellschaft",
            url: "index.html#society"
        },
        {
            key: "nav.fleet",
            name: "Unsere Flotte",
            url: "fleet.html"
        },
        {
            key: "nav.interior",
            name: "Einblicke",
            url: "interior.html"
        },
        {
            key: "nav.membership",
            name: "Mitgliedschaft",
            url: "membership.html"
        },
        {
            key: "nav.concierge",
            name: "Privater Concierge",
            url: "access.html"
        }
    ];

    const loadingScripts = new Map();

    function loadScript(filename, globalName) {

        if (window[globalName]) {
            return Promise.resolve(window[globalName]);
        }

        if (loadingScripts.has(filename)) {
            return loadingScripts.get(filename);
        }

        const promise = new Promise((resolve, reject) => {

            const script = document.createElement("script");

            script.src = filename + "?v=" + VERSION;

            script.onload = () => resolve(window[globalName]);

            script.onerror = () => reject(
                new Error(filename + " konnte nicht geladen werden.")
            );

            document.head.appendChild(script);

        });

        loadingScripts.set(filename, promise);

        promise.catch(() => {
            loadingScripts.delete(filename);
        });

        return promise;

    }

    function initializeNavigation() {

        document.querySelectorAll("[data-navigation]")
            .forEach(nav => {

                nav.innerHTML = "";

                nav.setAttribute(
                    "aria-label",
                    "ALTITUDE Navigation"
                );

                navigation.forEach(item => {

                    const link = document.createElement("a");

                    link.href = item.url;
                    link.textContent = item.name;
                    link.dataset.i18n = item.key;

                    nav.appendChild(link);

                });

            });

        if (!window.AltitudeLanguage) {

            loadScript(
                "language.js",
                "AltitudeLanguage"
            ).catch(console.warn);

        } else {

            window.AltitudeLanguage.refresh();

        }

    }

    function showExecutiveNotification(
        title,
        message,
        department
    ) {

        if (
            !window.AltitudeDirector ||
            !AltitudeDirector.isLoggedIn()
        ) {
            return;
        }

        if (
            location.pathname.endsWith("headquarters.html")
        ) {
            return;
        }

        let container = document.getElementById(
            "altitude-executive-notifications"
        );

        if (!container) {

            container = document.createElement("div");

            container.id =
                "altitude-executive-notifications";

            Object.assign(container.style, {

                position: "fixed",
                right: "20px",
                bottom: "20px",
                width: "min(340px, calc(100vw - 40px))",
                zIndex: "99999",
                display: "grid",
                gap: "10px"

            });

            document.body.appendChild(container);

        }

        const notification = document.createElement("div");

        Object.assign(notification.style, {

            background: "rgba(16,19,16,.98)",
            border: "1px solid #c4ae85",
            padding: "22px",
            color: "#e7e1d7",
            fontFamily: "Manrope, sans-serif",
            boxShadow: "0 15px 50px #0006"

        });

        const heading = document.createElement("div");

        heading.textContent = title;

        Object.assign(heading.style, {

            fontSize: "9px",
            letterSpacing: "3px",
            color: "#c4ae85",
            marginBottom: "12px"

        });

        const text = document.createElement("div");

        text.textContent = message;

        Object.assign(text.style, {

            fontSize: "12px",
            lineHeight: "1.8"

        });

        const link = document.createElement("a");

        link.href =
            "headquarters.html#" +
            encodeURIComponent(department || "dashboard");

        link.textContent = "THE DIRECTORATE";

        Object.assign(link.style, {

            display: "inline-block",
            color: "#c4ae85",
            fontSize: "9px",
            letterSpacing: "2px",
            textDecoration: "none",
            borderBottom: "1px solid #c4ae85",
            paddingBottom: "5px",
            marginTop: "18px"

        });

        const close = document.createElement("button");

        close.textContent = "×";

        close.setAttribute(
            "aria-label",
            "Benachrichtigung schließen"
        );

        Object.assign(close.style, {

            float: "right",
            border: "0",
            background: "transparent",
            color: "#c4ae85",
            fontSize: "20px",
            cursor: "pointer"

        });

        close.addEventListener("click", () => {

            notification.remove();

        });

        notification.append(
            close,
            heading,
            text,
            link
        );

        container.appendChild(notification);

        while (container.children.length > 3) {

            container.firstElementChild.remove();

        }

        setTimeout(() => {

            notification.remove();

        }, 15000);

    }

    function initializeNotifications() {

        document.addEventListener(
            "altitude:newrequest",
            event => {

                const request = event.detail;

                if (!request) return;

                showExecutiveNotification(

                    request.level === 5
                        ? "AETHER · CLASSIFIED"
                        : "PRIVATE RESERVATION",

                    (request.membership || "Private Member") +
                    " · " +
                    (request.departure || "") +
                    " → " +
                    (request.destination || ""),

                    request.level === 5
                        ? "classified"
                        : "reservations"

                );

            }
        );

        document.addEventListener(
            "altitude:newcandidate",
            event => {

                const candidate = event.detail;

                if (!candidate) return;

                showExecutiveNotification(

                    "THE INVITATION OFFICE",

                    "Neuer " +
                    candidate.membership +
                    " Kandidat.",

                    candidate.level === 5
                        ? "classified"
                        : "members"

                );

            }
        );

        document.addEventListener(
            "altitude:executivedecision",
            event => {

                showExecutiveNotification(

                    "EXECUTIVE AFFAIRS",

                    event.detail?.title ||
                    "Eine Geschäftsentscheidung steht aus.",

                    "executive"

                );

            }
        );

    }

    async function initializeCompany() {

        try {

            await loadScript(
                "director-auth.js",
                "AltitudeDirector"
            );

            initializeNotifications();

            await loadScript(
                "engine.js",
                "AltitudeEngine"
            );

        } catch (error) {

            console.warn(
                "ALTITUDE Company System:",
                error.message
            );

        }

    }

    function initialize() {

        initializeNavigation();

        initializeCompany();

    }

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            initialize,
            { once: true }
        );

    } else {

        initialize();

    }

})();
