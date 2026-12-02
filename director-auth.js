
(function () {

    "use strict";

    const SESSION_KEY = "altitude-director-session";
    const SESSION_DURATION = 15 * 60 * 1000;

    /* DEMO EXECUTIVE ACCOUNT */

    const account = {
        username: "AS.FOUNDER",
        password: "Imperium@06!Veyron",
        title: "Founder & Chief Executive Officer",
        status: "SOVEREIGN",
        level: 6,
        color: "#c4ae85",
        permissions: [
            "headquarters",
            "memberships",
            "reservations",
            "concierge",
            "fleet",
            "pricing",
            "finance",
            "classified",
            "aether",
            "settings"
        ]
    };

    function getProfile() {

        return {
            username: account.username,
            title: account.title,
            status: account.status,
            level: account.level,
            color: account.color,
            permissions: [...account.permissions]
        };

    }

    /* DIRECTOR LOGIN */

    function login(username, password) {

        if (
            String(username).trim().toUpperCase()
                !== account.username ||
            String(password) !== account.password
        ) {

            return {
                success: false,
                error: "ACCESS_DENIED"
            };

        }

        try {

            const now = Date.now();

            sessionStorage.setItem(
                SESSION_KEY,
                JSON.stringify({
                    username: account.username,
                    loginTime: now,
                    lastActivity: now
                })
            );

            return {
                success: true,
                director: getProfile()
            };

        } catch (error) {

            return {
                success: false,
                error: "STORAGE_ERROR"
            };

        }

    }

    /* SESSION CONTROL */

    function getSession() {

        try {

            const session = JSON.parse(
                sessionStorage.getItem(SESSION_KEY)
            );

            if (!session) {
                return null;
            }

            if (
                session.username !== account.username ||
                !Number.isFinite(session.lastActivity) ||
                session.lastActivity > Date.now() ||
                Date.now() - session.lastActivity
                    >= SESSION_DURATION
            ) {

                sessionStorage.removeItem(SESSION_KEY);

                return null;

            }

            return session;

        } catch (error) {

            return null;

        }

    }

    function isLoggedIn() {

        return getSession() !== null;

    }

    function getDirector() {

        return isLoggedIn()
            ? getProfile()
            : null;

    }

    function hasPermission(permission) {

        const director = getDirector();

        return director !== null &&
            director.permissions.includes(permission);

    }

    function requireAccess() {

        const director = getDirector();

        if (!director) {

            window.location.replace(
                "director-access.html"
            );

            return null;

        }

        return director;

    }

    function refreshSession() {

        const session = getSession();

        if (!session) {
            return false;
        }

        session.lastActivity = Date.now();

        try {

            sessionStorage.setItem(
                SESSION_KEY,
                JSON.stringify(session)
            );

            return true;

        } catch (error) {

            return false;

        }

    }

    function logout() {

        sessionStorage.removeItem(SESSION_KEY);

        window.location.replace(
            "director-access.html"
        );

    }

    /* AUTOMATIC SESSION PROTECTION */

    let protectionActive = false;
    let lastRefresh = 0;

    function protectPage() {

        const director = requireAccess();

        if (!director) {
            return null;
        }

        if (protectionActive) {
            return director;
        }

        protectionActive = true;

        function registerActivity() {

            if (!isLoggedIn()) {

                logout();

                return;

            }

            if (Date.now() - lastRefresh > 1000) {

                refreshSession();

                lastRefresh = Date.now();

            }

        }

        [
            "pointerdown",
            "pointermove",
            "keydown",
            "touchstart",
            "scroll"
        ].forEach(function (event) {

            window.addEventListener(
                event,
                registerActivity,
                { passive: true }
            );

        });

        window.addEventListener(
            "pageshow",
            function () {

                if (!isLoggedIn()) {
                    logout();
                }

            }
        );

        document.addEventListener(
            "visibilitychange",
            function () {

                if (!document.hidden &&
                    !isLoggedIn()) {

                    logout();

                }

            }
        );

        setInterval(function () {

            if (!isLoggedIn()) {

                logout();

            }

        }, 1000);

        return director;

    }

    function getLanguage() {

        try {

            return localStorage.getItem(
                "altitude-language"
            ) === "en" ? "en" : "de";

        } catch (error) {

            return "de";

        }

    }

    /* PUBLIC AUTH INTERFACE */

    window.AltitudeDirector = {

        login,
        logout,
        isLoggedIn,
        getDirector,
        hasPermission,
        requireAccess,
        refreshSession,
        protectPage,
        getLanguage

    };

})();
