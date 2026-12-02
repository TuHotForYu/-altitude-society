
(() => {

    "use strict";

    const SESSION_KEY = "altitude-session";
    const MEMBERS_KEY = "altitude-members";
    const REQUESTS_KEY = "altitude-requests";
    const PROFILES_KEY = "altitude-member-profiles";

    const TEST_ACCOUNTS = {
        "1234567891": 1,
        "1234567892": 2,
        "1234567893": 3,
        "1234567894": 4,
        "1234567895": 5
    };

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

    function readStorage(key, fallback) {

        try {

            const value = localStorage.getItem(key);

            return value
                ? JSON.parse(value)
                : fallback;

        } catch (error) {

            return fallback;

        }

    }

    function writeStorage(key, value) {

        localStorage.setItem(
            key,
            JSON.stringify(value)
        );

    }

    function normalizeNumber(number) {

        return String(number ?? "")
            .replace(/[\s-]/g, "");

    }

    function getRegisteredMembers() {

        const members = readStorage(
            MEMBERS_KEY,
            []
        );

        return Array.isArray(members)
            ? members
            : [];

    }

    function getRegisteredMember(number) {

        number = normalizeNumber(number);

        return getRegisteredMembers().find(
            member =>
                normalizeNumber(member.number) === number
        ) || null;

    }

    function isTestAccount(number) {

        return Object.prototype.hasOwnProperty.call(
            TEST_ACCOUNTS,
            normalizeNumber(number)
        );

    }

    function getLevel(number) {

        number = normalizeNumber(number);

        if (!/^\d{10}$/.test(number)) {
            return null;
        }

        const registered = getRegisteredMember(number);

        if (registered) {

            if (registered.status !== "active") {
                return null;
            }

            return levels[Number(registered.level)] || null;

        }

        if (isTestAccount(number)) {

            return levels[TEST_ACCOUNTS[number]];

        }

        return null;

    }

    function getPermissions(level) {

        const permissions = [];

        for (let i = 1; i <= level; i++) {

            if (levels[i]) {

                permissions.push(
                    ...levels[i].permissions
                );

            }

        }

        return [...new Set(permissions)];

    }

    function defaultProfile() {

        return {

            displayName: "",
            preferredAirport: "",
            preferredAircraft: "",
            preferredDestination: "",
            preferredMeal: "",
            preferredDrink: "",
            cabinTemperature: 22,
            cabinLighting: "warm",
            musicPreference: "",
            dietaryRequirements: "",
            travelCompanions: [],
            specialRequests: "",
            updatedAt: null

        };

    }

    function getProfile(number) {

        number = normalizeNumber(number);

        const profiles = readStorage(
            PROFILES_KEY,
            {}
        );

        return {

            ...defaultProfile(),

            ...(profiles?.[number] || {})

        };

    }

    function createMember(number) {

        number = normalizeNumber(number);

        const tier = getLevel(number);

        if (!tier) return null;

        const registered = getRegisteredMember(number);

        const profile = getProfile(number);

        return {

            number,

            ...tier,

            membership: tier.name,

            fullName:
                registered?.name ||
                profile.displayName ||
                "Private Member",

            displayName:
                profile.displayName ||
                registered?.name ||
                "Private Member",

            status:
                registered?.status || "active",

            annualFee:
                registered?.annualFee || null,

            joinedAt:
                registered?.joinedAt || null,

            nextRenewalAt:
                registered?.nextRenewalAt || null,

            completedFlights:
                registered?.completedFlights || 0,

            totalFlightSpend:
                registered?.totalFlightSpend || 0,

            loyalty:
                registered?.loyalty || 0,

            classified:
                tier.level === 5,

            registered:
                Boolean(registered),

            testAccount:
                !registered && isTestAccount(number),

            simulated: true,

            profile,

            permissions:
                getPermissions(tier.level)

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

        const member = createMember(number);

        if (!member) {

            return {
                success: false,
                error: "INVALID_LEVEL"
            };

        }

        try {

            sessionStorage.setItem(
                SESSION_KEY,
                JSON.stringify({

                    number,

                    loginTime: Date.now(),

                    simulated: true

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
            member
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

        const discount = member
            ? member.discount
            : 0;

        return Math.round(
            price * (1 - discount / 100) * 100
        ) / 100;

    }

    /* PERSONAL TRAVEL PROFILE */

    function saveProfile(changes) {

        const member = getMember();

        if (!member) {

            throw new Error(
                "Keine aktive Mitgliedschaft."
            );

        }

        const allowedFields = Object.keys(
            defaultProfile()
        ).filter(key => key !== "updatedAt");

        const profile = getProfile(member.number);

        allowedFields.forEach(key => {

            if (
                !Object.prototype.hasOwnProperty.call(
                    changes,
                    key
                )
            ) {
                return;
            }

            const value = changes[key];

            if (key === "cabinTemperature") {

                const temperature = Number(value);

                if (Number.isFinite(temperature)) {

                    profile[key] = Math.max(
                        16,
                        Math.min(28, temperature)
                    );

                }

            } else if (key === "travelCompanions") {

                profile[key] = Array.isArray(value)

                    ? value.slice(0,19).map(
                        name => String(name).slice(0,100)
                    )

                    : [];

            } else {

                profile[key] = String(value ?? "")
                    .slice(0,2000);

            }

        });

        profile.updatedAt = new Date().toISOString();

        const stored = readStorage(
            PROFILES_KEY,
            {}
        );

        const profiles =
            stored &&
            typeof stored === "object" &&
            !Array.isArray(stored)

                ? stored

                : {};

        profiles[member.number] = profile;

        writeStorage(
            PROFILES_KEY,
            profiles
        );

        document.dispatchEvent(

            new CustomEvent(
                "altitude:profilechange",
                {
                    detail: {
                        number: member.number,
                        profile
                    }
                }
            )

        );

        return profile;

    }

    function getTravelProfile() {

        const member = getMember();

        return member
            ? getProfile(member.number)
            : null;

    }

    /* PERSONAL RESERVATIONS */

    function getReservations() {

        const member = getMember();

        if (!member) return [];

        const requests = readStorage(
            REQUESTS_KEY,
            []
        );

        if (!Array.isArray(requests)) {
            return [];
        }

        return requests

            .filter(request =>

                normalizeNumber(
                    request.memberNumber
                ) === member.number

            )

            .sort((a,b) =>

                (Date.parse(b.createdAt) || 0) -
                (Date.parse(a.createdAt) || 0)

            );

    }

    function isFlightReservation(request) {

        return (

            request.type === "flight-reservation" ||

            Boolean(
                request.departureAirport &&
                request.destinationAirport
            )

        );

    }

    function getUpcomingJourneys() {

        return getReservations()

            .filter(isFlightReservation)

            .filter(request =>

                [
                    "confirmed",
                    "in-progress"
                ].includes(request.status)

            )

            .sort((a,b) =>

                (
                    Date.parse(
                        a.departureAt || a.date
                    ) || 0
                ) -

                (
                    Date.parse(
                        b.departureAt || b.date
                    ) || 0
                )

            );

    }

    function getPendingReservations() {

        return getReservations().filter(request =>

            [
                "pending",
                "pending-local"
            ].includes(request.status)

        );

    }

    function getTravelHistory() {

        return getReservations()

            .filter(isFlightReservation)

            .filter(request =>
                request.status === "completed"
            );

    }

    function getTravelStatistics() {

        const history = getTravelHistory();

        const destinations = new Set();

        const countries = new Set();

        let distance = 0;
        let flightHours = 0;
        let totalSpent = 0;

        history.forEach(request => {

            if (
                request.destinationAirport ||
                request.destination
            ) {

                destinations.add(

                    request.destinationAirport ||
                    request.destination

                );

            }

            if (request.destinationCountry) {

                countries.add(
                    request.destinationCountry
                );

            }

            const legs = request.tripType === "roundtrip"
                ? 2
                : 1;

            distance += Number(

                request.totalDistance ??

                (
                    request.distancePerLeg != null

                        ? request.distancePerLeg * legs

                        : request.distance || 0
                )

            ) || 0;

            flightHours += Number(

                request.totalFlightHours ??
                request.flightHours ??
                0

            ) || 0;

            totalSpent += Number(

                request.actualRevenue ??
                request.finalPrice ??
                0

            ) || 0;

        });

        return {

            completedJourneys: history.length,

            upcomingJourneys:
                getUpcomingJourneys().length,

            pendingReservations:
                getPendingReservations().length,

            destinations: [...destinations],

            destinationCount: destinations.size,

            countries: [...countries],

            countryCount: countries.size,

            distance: Math.round(distance),

            flightHours:
                Math.round(flightHours * 10) / 10,

            totalSpent,

            simulated: true

        };

    }

    /* MY HANGAR DATA INTERFACE */

    function getHangarOverview() {

        const member = getMember();

        if (!member) return null;

        return {

            member,

            profile: getTravelProfile(),

            reservations: getReservations(),

            upcomingJourneys:
                getUpcomingJourneys(),

            pendingReservations:
                getPendingReservations(),

            history:
                getTravelHistory(),

            statistics:
                getTravelStatistics(),

            privileges:
                member.permissions,

            simulated: true

        };

    }

    window.addEventListener(
        "storage",
        event => {

            if (

                [
                    MEMBERS_KEY,
                    REQUESTS_KEY,
                    PROFILES_KEY
                ].includes(event.key)

            ) {

                document.dispatchEvent(

                    new CustomEvent(
                        "altitude:memberdatachange"
                    )

                );

            }

        }
    );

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
        calculatePrice,

        getTravelProfile,
        saveProfile,
        getReservations,
        getUpcomingJourneys,
        getPendingReservations,
        getTravelHistory,
        getTravelStatistics,
        getHangarOverview

    };

})();
