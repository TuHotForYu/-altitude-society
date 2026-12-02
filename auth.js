
(() => {

    "use strict";

    const SESSION_KEY = "altitude-session";

    const levels = {

        1: {
            name: "NOIR",
            level: 1,
            discount: 5,
            color: "#b9c1c9",
            background: "#11151a",
            office: "Private Concierge",
            greeting: {
                de: "Willkommen in Ihrer privaten Reisewelt.",
                en: "Welcome to your private world of travel."
            },
            permissions: [
                "flight",
                "travel-profile",
                "private-lounge",
                "exclusive-offers"
            ]
        },

        2: {
            name: "AUREL",
            level: 2,
            discount: 10,
            color: "#d9ba7b",
            background: "#211a10",
            office: "Signature Concierge",
            greeting: {
                de: "Ihre Reise. Bis ins Detail veredelt.",
                en: "Your journey. Refined in every detail."
            },
            permissions: [
                "chauffeur",
                "custom-menu",
                "priority-booking",
                "pet-transport",
                "personal-surprises"
            ]
        },

        3: {
            name: "ECLIPSE",
            level: 3,
            discount: 15,
            color: "#bca4d9",
            background: "#190f24",
            office: "Exclusive Journey Office",
            greeting: {
                de: "Entdecken Sie, was anderen verborgen bleibt.",
                en: "Discover what remains hidden from others."
            },
            permissions: [
                "private-islands",
                "private-villas",
                "cabin-atelier",
                "secret-destinations",
                "exclusive-events",
                "personal-travel-design"
            ]
        },

        4: {
            name: "OBSIDIAN",
            level: 4,
            discount: 20,
            color: "#dfbf85",
            background: "#100d08",
            office: "Office of Private Affairs",
            greeting: {
                de: "Die Welt steht zu Ihrer Verfügung.",
                en: "The world is at your disposal."
            },
            permissions: [
                "lifestyle-manager",
                "presidential-aircraft",
                "superyachts",
                "helicopter",
                "crew-selection",
                "private-office",
                "bespoke-experiences",
                "member-nomination"
            ]
        },

        5: {
            name: "AETHER",
            level: 5,
            discount: 25,
            color: "#83bca3",
            background: "#030806",
            office: "The Inner Sanctum",
            greeting: {
                de: "Ihre Anwesenheit wurde erwartet.",
                en: "Your presence was anticipated."
            },
            permissions: [
                "mystery-journey",
                "invisible-collection",
                "signature-aircraft",
                "secret-gathering",
                "legacy-membership",
                "direct-management"
            ]
        }

    };

    function normalizeNumber(number) {

        return String(number ?? "")
            .replace(/[\s-]/g, "");

    }

    function getLevel(number) {

        number = normalizeNumber(number);

        if (!/^\d{10}$/.test(number)) {
            return null;
        }

        return levels[Number(number.slice(-1))] || null;

    }

    function getPermissions(level) {

        const permissions = [];

        for (let i = 1; i <= level; i++) {

            permissions.push(
                ...levels[i].permissions
            );

        }

        return [...new Set(permissions)];

    }

    function createMember(number) {

        number = normalizeNumber(number);

        const tier = getLevel(number);

        if (!tier) return null;

        return {
            number,
            ...tier,
            permissions: getPermissions(tier.level)
        };

    }

    function login(number, password) {

        number = normalizeNumber(number);

        if (!/^\d{10}$/.test(number)) {

            return {
                success: false,
                error: "INVALID_NUMBER"
            };

        }

        if (!getLevel(number)) {

            return {
                success: false,
                error: "INVALID_LEVEL"
            };

        }

        if (!String(password ?? "").trim()) {

            return {
                success: false,
                error: "PASSWORD_REQUIRED"
            };

        }

        try {

            sessionStorage.setItem(
                SESSION_KEY,
                JSON.stringify({
                    number,
                    loginTime: Date.now()
                })
            );

        } catch (error) {

            return {
                success: false,
                error: "STORAGE_ERROR"
            };

        }

        return {
            success: true,
            member: createMember(number)
        };

    }

    function getMember() {

        try {

            const session = JSON.parse(
                sessionStorage.getItem(SESSION_KEY)
            );

            if (!session) return null;

            return createMember(session.number);

        } catch (error) {

            return null;

        }

    }

    function isLoggedIn() {

        return getMember() !== null;

    }

    function hasPermission(permission) {

        const member = getMember();

        return Boolean(
            member &&
            member.permissions.includes(permission)
        );

    }

    function requireAccess(minimumLevel = 1) {

        const member = getMember();

        if (!member || member.level < minimumLevel) {

            window.location.replace("access.html");

            return null;

        }

        return member;

    }

    function logout() {

        try {

            sessionStorage.removeItem(SESSION_KEY);

            sessionStorage.removeItem(
                "altitude-price-quote"
            );

        } catch (error) {}

        window.location.replace("access.html");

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

    function getGreeting() {

        const member = getMember();

        if (!member) return "";

        return member.greeting[getLanguage()];

    }

    function calculatePrice(originalPrice) {

        const member = getMember();

        const price = Number(originalPrice);

        if (!Number.isFinite(price) || price < 0) {
            return null;
        }

        const discount = member ? member.discount : 0;

        return Math.round(
            price * (1 - discount / 100) * 100
        ) / 100;

    }

    window.AltitudeAuth = {

        login,
        logout,
        getMember,
        getLevel,
        isLoggedIn,
        hasPermission,
        requireAccess,
        getLanguage,
        getGreeting,
        calculatePrice

    };

})();
