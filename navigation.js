
/* ALTITUDE SOCIETY
   Central Navigation System */

(function () {

    const navigation = [
        {
            key: "nav.society",
            name: "The Society",
            url: "index.html#society"
        },
        {
            key: "nav.fleet",
            name: "The Fleet",
            url: "fleet.html"
        },
        {
            key: "nav.interior",
            name: "Inside ALTITUDE",
            url: "interior.html"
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
