
(() => {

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

            const script = document.createElement("script");

            script.src = "language.js";

            document.head.appendChild(script);

        } else {

            window.AltitudeLanguage.refresh();

        }

    }

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            initializeNavigation
        );

    } else {

        initializeNavigation();

    }

})();
