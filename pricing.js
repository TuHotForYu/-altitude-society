
(() => {

    "use strict";

    const SETTINGS_KEY = "altitude-pricing-settings";
    const QUOTE_KEY = "altitude-price-quote";

    const UPDATE_INTERVAL = 30000;
    const PRICE_LOCK_DURATION = 15 * 60 * 1000;

    const defaults = {

        baseFee: 3500,
        hourlyRate: 9500,
        minimumPrice: 9500,
        cruiseSpeed: 900,
        demandMultiplier: 1,
        fuelMultiplier: 1,
        availability: 1,

        aircraft: {

            "Gulfstream G700": {
                hourlyRate: 9500,
                speed: 900,
                passengers: 19
            }

        }

    };

    function getSettings() {

        try {

            const saved = JSON.parse(
                localStorage.getItem(SETTINGS_KEY) || "{}"
            );

            return {
                ...defaults,
                ...saved,
                aircraft: {
                    ...defaults.aircraft,
                    ...saved.aircraft
                }
            };

        } catch {

            return structuredClone(defaults);

        }

    }

    function saveSettings(settings) {

        localStorage.setItem(
            SETTINGS_KEY,
            JSON.stringify(settings)
        );

    }

    /* SIMULIERTER LIVE-MARKT */

    function getMarket(timestamp = Date.now()) {

        const settings = getSettings();

        const slot = Math.floor(
            timestamp / UPDATE_INTERVAL
        );

        const wave = Math.sin(slot * 0.073);

        const movement = Math.sin(slot * 0.017);

        const demand = Math.max(
            0.1,
            Math.min(
                0.98,
                (0.55 + wave * 0.13 + movement * 0.09)
                * settings.demandMultiplier
            )
        );

        const fuel = (
            1 + Math.sin(slot * 0.009) * 0.045
        ) * settings.fuelMultiplier;

        return {

            demand: Math.round(demand * 100),

            fuelIndex: Math.round(fuel * 100),

            availability: settings.availability,

            timestamp: slot * UPDATE_INTERVAL,

            nextUpdate: (slot + 1) * UPDATE_INTERVAL,

            simulated: true

        };

    }

    /* FLUGSTRECKE BERECHNEN */

    function distance(lat1, lon1, lat2, lon2) {

        const radians = value =>
            value * Math.PI / 180;

        const earthRadius = 6371;

        const dLat = radians(lat2 - lat1);
        const dLon = radians(lon2 - lon1);

        const a =
            Math.sin(dLat / 2) ** 2 +
            Math.cos(radians(lat1)) *
            Math.cos(radians(lat2)) *
            Math.sin(dLon / 2) ** 2;

        return Math.round(
            earthRadius * 2 *
            Math.atan2(
                Math.sqrt(a),
                Math.sqrt(Math.max(0, 1 - a))
            )
        );

    }

    /* SAISON UND ABFLUGDATUM */

    function getDateFactors(departureDate, timestamp) {

        const date = new Date(departureDate);

        if (!Number.isFinite(date.getTime())) {
            throw new Error("INVALID_DATE");
        }

        const days = (
            date.getTime() - timestamp
        ) / 86400000;

        const month = date.getMonth() + 1;

        let urgency = 1;
        let season = 1;

        if (days < 0) {
            throw new Error("DATE_IN_PAST");
        }

        if (days < 2) {

            urgency = 1.30;

        } else if (days < 7) {

            urgency = 1.15;

        } else if (days < 14) {

            urgency = 1.07;

        }

        if ([6, 7, 8, 12].includes(month)) {

            season = 1.12;

        }

        return { urgency, season };

    }

    /* MITGLIEDSRABATTE */

    function getDiscount(level) {

        const discounts = {

            1: 5,
            2: 10,
            3: 15,
            4: 20,
            5: 25

        };

        return discounts[level] || 0;

    }

    /* PREISBERECHNUNG */

    function calculate(options, timestamp = Date.now()) {

        const settings = getSettings();
        const market = getMarket(timestamp);

        const aircraftName =
            options.aircraft || "Gulfstream G700";

        const aircraft =
            settings.aircraft[aircraftName];

        if (!aircraft) {
            throw new Error("UNKNOWN_AIRCRAFT");
        }

        const kilometers = Number(options.distance);

        if (
            !Number.isFinite(kilometers) ||
            kilometers <= 0
        ) {
            throw new Error("INVALID_DISTANCE");
        }

        const passengers = Number(
            options.passengers || 1
        );

        if (
            !Number.isInteger(passengers) ||
            passengers < 1 ||
            passengers > aircraft.passengers
        ) {
            throw new Error("INVALID_PASSENGERS");
        }

        const factors = getDateFactors(
            options.departureDate,
            timestamp
        );

        const flightHours =
            kilometers / aircraft.speed + 0.5;

        const demandFactor =
            0.85 + market.demand / 200;

        const fuelFactor =
            0.65 + 0.35 * market.fuelIndex / 100;

        const availabilityFactor =
            1 + (1 - market.availability) * 0.25;

        const operatingPrice =
            settings.baseFee +
            flightHours * aircraft.hourlyRate;

        const marketPrice = Math.max(

            settings.minimumPrice,

            operatingPrice *
            demandFactor *
            fuelFactor *
            availabilityFactor *
            factors.urgency *
            factors.season

        );

        const originalPrice =
            Math.round(marketPrice / 10) * 10;

        const member = window.AltitudeAuth
            ? AltitudeAuth.getMember()
            : null;

        const level =
            member?.level || options.level || 0;

        const discount = getDiscount(level);

        const savings = Math.round(
            originalPrice * discount / 100
        );

        const extras = Math.max(
            0,
            Number(options.extras) || 0
        );

        const finalPrice =
            originalPrice - savings + extras;

        return {

            aircraft: aircraftName,

            distance: kilometers,

            passengers,

            flightHours,

            originalPrice,

            discount,

            savings,

            extras,

            finalPrice,

            currency: "EUR",

            market,

            factors,

            calculatedAt: timestamp,

            simulated: true

        };

    }

    /* PREISENTWICKLUNG DER LETZTEN 24 STUNDEN */

    function getHistory(options) {

        const history = [];
        const now = Date.now();

        for (let hour = 24; hour >= 0; hour--) {

            const timestamp =
                now - hour * 3600000;

            const quote = calculate(
                options,
                timestamp
            );

            history.push({

                timestamp,

                price: quote.finalPrice

            });

        }

        return history;

    }

    /* 15 MINUTEN PREISGARANTIE */

    function lockPrice(options) {

        const quote = calculate(options);

        const member = window.AltitudeAuth
            ? AltitudeAuth.getMember()
            : null;

        const locked = {

            ...quote,

            memberNumber: member?.number || null,

            options: { ...options },

            reference:
                "AS-Q-" +
                Date.now().toString(36).toUpperCase(),

            lockedAt: Date.now(),

            expiresAt:
                Date.now() + PRICE_LOCK_DURATION

        };

        sessionStorage.setItem(
            QUOTE_KEY,
            JSON.stringify(locked)
        );

        return locked;

    }

    function getLockedPrice() {

        try {

            const quote = JSON.parse(
                sessionStorage.getItem(QUOTE_KEY)
            );

            if (!quote) return null;

            const member = window.AltitudeAuth
                ? AltitudeAuth.getMember()
                : null;

            if (
                Date.now() >= quote.expiresAt ||
                quote.memberNumber !==
                    (member?.number || null)
            ) {

                clearLockedPrice();

                return null;

            }

            return quote;

        } catch {

            return null;

        }

    }

    function clearLockedPrice() {

        sessionStorage.removeItem(QUOTE_KEY);

    }

    /* LIVE-AKTUALISIERUNG */

    function subscribe(callback) {

        let lastSlot = -1;

        function update() {

            const market = getMarket();

            if (market.timestamp !== lastSlot) {

                lastSlot = market.timestamp;

                callback(market);

            }

        }

        update();

        const timer = setInterval(update, 1000);

        return () => clearInterval(timer);

    }

    /* WÄHRUNGSFORMAT */

    function formatPrice(price, language = "de") {

        return new Intl.NumberFormat(

            language === "en" ? "en-GB" : "de-DE",

            {
                style: "currency",
                currency: "EUR",
                maximumFractionDigits: 0
            }

        ).format(price);

    }

    window.AltitudePricing = {

        getSettings,
        saveSettings,
        getMarket,
        distance,
        calculate,
        getHistory,
        getDiscount,
        lockPrice,
        getLockedPrice,
        clearLockedPrice,
        subscribe,
        formatPrice

    };

})();
