
(function () {

    "use strict";

    const DAY = 86400000;
    const HOUR = 3600000;

    const FIRST_NAMES = [
        "Alexander", "Victoria", "Sebastian",
        "Isabelle", "Maximilian", "Charlotte",
        "Adrian", "Sophia", "Leonardo",
        "Amelia", "Gabriel", "Elena",
        "Nicholas", "Valentina", "James",
        "Olivia", "Julian", "Aurora",
        "Vincent", "Catherine", "Arthur",
        "Eleanor", "Raphael", "Camille"
    ];

    const LAST_NAMES = [
        "de Montclair", "Laurent", "Moreau",
        "Sterling", "Beaumont", "Ashford",
        "Delacroix", "Sinclair", "Vandermeer",
        "Rothwell", "Harrington", "Valmont",
        "Bellerose", "Westbrook", "Castell",
        "Montgomery", "Duval", "Kingsley",
        "Fontaine", "Blackwood", "Aldridge",
        "Evermont", "Whitmore", "Riverton"
    ];

    const PREFERENCES = {

        1: [
            "Ruhige Kabinenatmosphäre.",
            "Vegetarisches Menü.",
            "Abholung am privaten Terminal.",
            "Zusätzlicher Gepäckservice.",
            "Diskreter Empfang am Flughafen."
        ],

        2: [
            "Persönlicher Chauffeur am Zielort.",
            "Individuelles Drei-Gänge-Menü.",
            "Transport eines kleinen Haustiers.",
            "Champagner und frische Blumen.",
            "Persönliche Lieblingsprodukte an Bord."
        ],

        3: [
            "Individuelle Gestaltung der Kabine.",
            "Anschließender Aufenthalt in einer Privatvilla.",
            "Diskrete Organisation eines privaten Events.",
            "Persönlich abgestimmtes Lichtkonzept.",
            "Vollständige Reiseplanung durch den Concierge."
        ],

        4: [
            "Persönlich ausgewählte Flugbesatzung.",
            "Helikoptertransfer am Zielort.",
            "Anschließender Aufenthalt auf einer Superyacht.",
            "Exklusive Nutzung des Flugzeugs während der Reise.",
            "Individuelles Reisekonzept mit Lifestyle Manager."
        ],

        5: [
            "Vollständige Diskretion. Persönliche Abstimmung mit der Geschäftsleitung.",
            "Individuell gestaltete Signature Aircraft Experience.",
            "Vertrauliche Reiseplanung ohne öffentliche Kommunikation.",
            "Persönlicher Empfang durch die Geschäftsleitung."
        ]

    };

    let airports = [];
    let initialized = false;

    function database() {

        if (!window.AltitudeDatabase) {
            throw new Error("DATABASE_REQUIRED");
        }

        return window.AltitudeDatabase;

    }

    function clock() {

        if (!window.AltitudeClock) {
            throw new Error("CLOCK_REQUIRED");
        }

        return window.AltitudeClock;

    }

    function random(min, max) {

        return Math.floor(
            Math.random() * (max - min + 1)
        ) + min;

    }

    function choose(items) {

        return items.length
            ? items[random(0, items.length - 1)]
            : null;

    }

    function roundPrice(value) {

        return Math.round(value / 10) * 10;

    }

    function randomName() {

        return choose(FIRST_NAMES) + " " +
            choose(LAST_NAMES);

    }

    function distance(a, b) {

        const radians = value =>
            value * Math.PI / 180;

        const latitude = radians(b.lat - a.lat);
        const longitude = radians(b.lon - a.lon);

        const h =
            Math.sin(latitude / 2) ** 2 +
            Math.cos(radians(a.lat)) *
            Math.cos(radians(b.lat)) *
            Math.sin(longitude / 2) ** 2;

        return Math.round(
            6371 * 2 *
            Math.asin(Math.sqrt(Math.min(1, h)))
        );

    }

    async function initialize() {

        const response = await fetch(
            "airports.json",
            { cache: "no-cache" }
        );

        if (!response.ok) {

            throw new Error("AIRPORTS_UNAVAILABLE");

        }

        const data = await response.json();

        if (!Array.isArray(data)) {

            throw new Error("INVALID_AIRPORT_DATA");

        }

        airports = data.filter(airport =>
            airport.iata &&
            airport.city &&
            Number.isFinite(airport.lat) &&
            Number.isFinite(airport.lon)
        );

        if (airports.length < 2) {

            throw new Error("NOT_ENOUGH_AIRPORTS");

        }

        initialized = true;

        const settings = database().getSimulation();

        if (!Number.isFinite(settings.nextRequestAt)) {

            scheduleNext();

        }

        return airports.length;

    }

    /* MEMBERSHIP DISTRIBUTION */

    function selectLevel() {

        const settings = database().getSimulation();

        const available = database()
            .getTiers()
            .filter(tier =>
                database().getMembers().some(member =>
                    member.level === tier.level &&
                    member.status === "active"
                )
            );

        const weights = available.map(tier => ({

            level: tier.level,

            weight: Math.max(
                0,
                Number(
                    settings.probabilities[tier.level]
                ) || 0
            )

        }));

        const total = weights.reduce(
            (sum, item) => sum + item.weight,
            0
        );

        if (total <= 0) {

            throw new Error("NO_ELIGIBLE_MEMBERS");

        }

        let roll = Math.random() * total;

        for (const item of weights) {

            roll -= item.weight;

            if (roll < 0) {
                return item.level;
            }

        }

        return weights[weights.length - 1].level;

    }

    function selectMember(level) {

        const members = database().getMembers()
            .filter(member =>
                member.level === level &&
                member.status === "active"
            );

        const member = choose(members);

        if (!member) {

            throw new Error("NO_ACTIVE_MEMBER");

        }

        if (
            !member.name ||
            member.name.startsWith("Private Member ")
        ) {

            member.name = randomName();

            database().saveMember(member);

        }

        return member;

    }

    /* AIRCRAFT AND DESTINATIONS */

    function selectAircraft() {

        const fleet = database().getFleet();

        const models = database()
            .getBookableModels()
            .filter(model =>
                fleet.some(aircraft =>
                    aircraft.modelId === model.id &&
                    !["sold", "retired", "ordered"]
                        .includes(aircraft.status)
                )
            );

        const model = choose(models);

        if (!model) {

            throw new Error("NO_BOOKABLE_AIRCRAFT");

        }

        return model;

    }

    function selectRoute(model, level) {

        const premiumDestinations = [
            "NCE", "CEQ", "MIA", "OPF",
            "DXB", "DWC", "MLE", "SEZ",
            "NAS", "JMK", "IBZ", "GVA",
            "TEB", "VNY", "MRU"
        ];

        const europeanOrigins = [
            "DUS", "CGN", "FRA", "MUC",
            "ZRH", "GVA", "LBG", "FAB",
            "LTN", "NCE", "VIE"
        ];

        const origins = airports.filter(airport =>
            europeanOrigins.includes(airport.iata)
        );

        const destinations = level >= 3
            ? airports.filter(airport =>
                premiumDestinations.includes(
                    airport.iata
                )
            )
            : airports;

        const range = Number(model.rangeKm) * 0.94;

        for (let attempt = 0; attempt < 200; attempt++) {

            const from = choose(
                origins.length ? origins : airports
            );

            const to = choose(
                destinations.length
                    ? destinations
                    : airports
            );

            if (!from || !to || from.iata === to.iata) {

                continue;

            }

            const kilometers = distance(from, to);

            if (
                kilometers >= 250 &&
                kilometers <= range
            ) {

                return {
                    from,
                    to,
                    kilometers
                };

            }

        }

        throw new Error("NO_VALID_ROUTE");

    }

    /* JOURNEY DATES */

    function createJourney(model, kilometers, level) {

        const currentTime = clock().now();

        const departure = new Date(
            currentTime + random(2, 45) * DAY
        );

        departure.setUTCHours(
            random(7, 19),
            choose([0, 15, 30, 45]),
            0,
            0
        );

        const flightHours =
            kilometers / model.cruiseSpeed + 0.5;

        const tripType =
            level >= 4 || Math.random() < 0.8
                ? "roundtrip"
                : "oneway";

        const duration = level >= 3
            ? random(3, 21)
            : random(2, 10);

        const arrival = new Date(
            departure.getTime() +
            flightHours * HOUR
        );

        let returnDeparture = null;
        let returnArrival = null;

        if (tripType === "roundtrip") {

            returnDeparture = new Date(
                departure.getTime() + duration * DAY
            );

            returnArrival = new Date(
                returnDeparture.getTime() +
                flightHours * HOUR
            );

        }

        const end = returnArrival || arrival;

        return {

            tripType,

            departureAt: departure.toISOString(),

            arrivalAt: arrival.toISOString(),

            returnDepartureAt: returnDeparture
                ? returnDeparture.toISOString()
                : null,

            returnArrivalAt: returnArrival
                ? returnArrival.toISOString()
                : null,

            travelStart: departure.toISOString(),

            travelEnd: end.toISOString(),

            durationDays: Math.max(
                1,
                Math.ceil(
                    (end - departure) / DAY
                )
            ),

            flightHours,

            totalFlightHours:
                flightHours *
                (tripType === "roundtrip" ? 2 : 1)

        };

    }

    /* FINANCIAL CALCULATION */

    function calculatePrice(model, journey, member) {

        const settings = database().getSimulation();

        const demand = Math.max(
            0.5,
            Math.min(
                2,
                Number(settings.demand) || 1
            )
        );

        const marketFactor =
            random(95, 115) / 100;

        const segments =
            journey.tripType === "roundtrip"
                ? 2
                : 1;

        const waitingFee =
            journey.tripType === "roundtrip"
                ? journey.durationDays * 2500
                : 0;

        const basePrice =

            segments * 3500 +

            journey.totalFlightHours *
            model.hourlyRate +

            waitingFee;

        const originalPrice = roundPrice(
            basePrice * demand * marketFactor
        );

        const discount = member.discount;

        const savings = roundPrice(
            originalPrice * discount / 100
        );

        const extras = {

            1: [0, 250, 500, 1000],

            2: [0, 1500, 2500, 5000],

            3: [5000, 10000, 20000, 35000],

            4: [15000, 25000, 50000, 100000],

            5: [25000, 50000, 100000, 250000]

        };

        const extrasPrice = choose(
            extras[member.level]
        );

        const finalPrice =
            originalPrice - savings + extrasPrice;

        const estimatedOperatingCost = roundPrice(

            journey.totalFlightHours *
            model.operatingCostPerHour +

            journey.durationDays * 1500 +

            extrasPrice * 0.55

        );

        return {

            originalPrice,

            discount,

            savings,

            extrasPrice,

            finalPrice,

            estimatedOperatingCost,

            estimatedProfit:
                finalPrice - estimatedOperatingCost,

            currency: "EUR"

        };

    }

    /* REQUEST GENERATOR */

    function generateRequest(options = {}) {

        if (!initialized) {

            throw new Error("SIMULATION_NOT_INITIALIZED");

        }

        const db = database();

        const level = options.level === undefined
            ? selectLevel()
            : Number(options.level);

        if (!db.getTier(level)) {

            throw new Error("INVALID_MEMBERSHIP");

        }

        const member = selectMember(level);

        const model = selectAircraft();

        const route = selectRoute(model, level);

        const journey = createJourney(
            model,
            route.kilometers,
            level
        );

        const price = calculatePrice(
            model,
            journey,
            member
        );

        const passengers = random(
            1,
            Math.min(
                model.passengers,
                level >= 4 ? 12 : 8
            )
        );

        const record = db.addRequest({

            reference: db.createId("AS-B"),

            type: "flight-reservation",

            source: "automatic-simulation",

            customerName: member.name,

            memberNumber: member.number,

            membership: member.membership,

            level,

            service: level === 5
                ? "signature-aircraft"
                : "flight",

            classified: level === 5,

            priority: level,

            departure: route.from.city,

            departureAirport: route.from.iata,

            departureCountry: route.from.country,

            destination: route.to.city,

            destinationAirport: route.to.iata,

            destinationCountry: route.to.country,

            date: journey.departureAt.slice(0, 10),

            time: journey.departureAt.slice(11, 16),

            returnDate: journey.returnDepartureAt
                ? journey.returnDepartureAt.slice(0, 10)
                : null,

            returnTime: journey.returnDepartureAt
                ? journey.returnDepartureAt.slice(11, 16)
                : null,

            passengers,

            aircraft: model.name,

            modelId: model.id,

            assignedAircraft: null,

            distance: route.kilometers *
                (journey.tripType === "roundtrip" ? 2 : 1),

            distancePerLeg: route.kilometers,

            ...journey,

            ...price,

            extras: [],

            wishes: choose(PREFERENCES[level]),

            generatedOffline: Boolean(options.offline),

            requiresExecutiveApproval: level === 5,

            simulated: true

        });

        const settings = db.getSimulation();

        settings.generatedCount =
            Number(settings.generatedCount || 0) + 1;

        settings.lastGeneratedAt = Date.now();

        db.saveSimulation(settings);

        document.dispatchEvent(
            new CustomEvent("altitude:newrequest", {
                detail: record
            })
        );

        return record;

    }

    /* REAL-TIME REQUEST SCHEDULER */

    function scheduleNext(from = Date.now()) {

        const db = database();

        const settings = db.getSimulation();

        const demand = Math.max(
            0.5,
            Math.min(
                2,
                Number(settings.demand) || 1
            )
        );

        const minimum = Math.max(
            15000,
            Number(settings.minimumInterval) || 60000
        );

        const maximum = Math.max(
            minimum,
            Number(settings.maximumInterval) || 120000
        );

        settings.nextRequestAt = from +
            Math.round(
                random(minimum, maximum) / demand
            );

        db.saveSimulation(settings);

        return settings.nextRequestAt;

    }

    function tick() {

        if (!initialized) {

            return null;

        }

        const settings = database().getSimulation();

        if (!settings.enabled) {

            return null;

        }

        if (
            clock().getOverview().paused ||
            document.hidden
        ) {

            return null;

        }

        if (!Number.isFinite(settings.nextRequestAt)) {

            scheduleNext();

            return null;

        }

        if (Date.now() < settings.nextRequestAt) {

            return null;

        }

        scheduleNext();

        try {

            return generateRequest();

        } catch (error) {

            console.warn(
                "Request generation failed",
                error
            );

            return null;

        }

    }

    /* PROTECTED OFFLINE REQUESTS */

    function catchUp(absenceMilliseconds) {

        const settings = database().getSimulation();

        if (
            !initialized ||
            !settings.enabled ||
            !settings.offlineGeneration ||
            clock().getOverview().paused
        ) {

            return [];

        }

        const elapsed = Math.max(
            0,
            Number(absenceMilliseconds) || 0
        );

        const averageInterval = (

            Number(settings.minimumInterval) +

            Number(settings.maximumInterval)

        ) / 2;

        const limit = Math.max(
            0,
            Math.min(
                30,
                Number(settings.maximumOfflineRequests)
                || 0
            )
        );

        const count = Math.min(

            limit,

            Math.floor(
                elapsed / Math.max(15000, averageInterval)
            )

        );

        const generated = [];

        for (let i = 0; i < count; i++) {

            try {

                generated.push(
                    generateRequest({
                        offline: true
                    })
                );

            } catch (error) {

                console.warn(
                    "Offline generation stopped",
                    error
                );

                break;

            }

        }

        scheduleNext();

        return generated;

    }

    /* EXECUTIVE CONTROLS */

    function setEnabled(enabled) {

        const settings = database().getSimulation();

        settings.enabled = Boolean(enabled);

        database().saveSimulation(settings);

        if (settings.enabled) {

            scheduleNext();

        }

        return settings.enabled;

    }

    function setDemand(value) {

        value = Number(value);

        if (
            !Number.isFinite(value) ||
            value < 0.5 ||
            value > 2
        ) {

            throw new Error("INVALID_DEMAND");

        }

        const settings = database().getSimulation();

        settings.demand = value;

        database().saveSimulation(settings);

        scheduleNext();

        return value;

    }

    function getOverview() {

        const settings = database().getSimulation();

        return {

            enabled: settings.enabled,

            initialized,

            generatedCount: settings.generatedCount,

            demand: settings.demand,

            nextRequestAt: settings.nextRequestAt,

            secondsUntilNextRequest: Math.max(
                0,
                Math.ceil(
                    (
                        Number(settings.nextRequestAt) -
                        Date.now()
                    ) / 1000
                )
            ),

            offlineProtection: true,

            airports: airports.length

        };

    }

    window.AltitudeSimulation = {

        initialize,

        generateRequest,

        scheduleNext,

        tick,

        catchUp,

        setEnabled,

        setDemand,

        getOverview

    };

})();
