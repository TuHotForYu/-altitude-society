
(function () {

    "use strict";

    const DAY = 86400000;
    const KEY = "altitude-executive-affairs";

    function db() {
        return window.AltitudeDatabase;
    }

    function clock() {
        return window.AltitudeClock;
    }

    function now() {
        return clock().now();
    }

    function iso(timestamp = now()) {
        return new Date(timestamp).toISOString();
    }

    function random(min, max) {
        return Math.floor(
            Math.random() * (max - min + 1)
        ) + min;
    }

    function choose(items) {
        return items[random(0, items.length - 1)];
    }

    function clamp(value) {
        return Math.max(0, Math.min(100, value));
    }

    function read() {

        try {

            return {
                enabled: true,
                nextEventAt: null,
                investments: [],
                partnerships: [],
                generatedCount: 0,
                ...JSON.parse(
                    localStorage.getItem(KEY) || "{}"
                )
            };

        } catch (error) {

            return {
                enabled: true,
                nextEventAt: null,
                investments: [],
                partnerships: [],
                generatedCount: 0
            };

        }

    }

    function save(state) {

        localStorage.setItem(
            KEY,
            JSON.stringify(state)
        );

        document.dispatchEvent(
            new CustomEvent("altitude:executivechange")
        );

        return state;

    }

    function requireDirector() {

        if (
            !window.AltitudeDirector ||
            !AltitudeDirector.isLoggedIn()
        ) {

            throw new Error(
                "DIRECTOR_ACCESS_REQUIRED"
            );

        }

    }

    /* EVENT COLLECTION */

    const EVENTS = [

        {
            id: "riviera-terminal",
            category: "investment",
            title: "Project Riviera",
            location: "Französische Riviera",
            description:
                "Ein exklusives Privatjet-Terminal steht zur Übernahme bereit.",
            cost: 48000000,
            annualRevenue: 8200000,
            annualCost: 2400000,
            reputation: 3,
            exclusivity: 2,
            positive: true,
            important: true
        },

        {
            id: "alpine-terminal",
            category: "investment",
            title: "Project Alpine",
            location: "Schweiz",
            description:
                "Ein privates Terminal in den Alpen bietet Zugang zu einer exklusiven internationalen Kundschaft.",
            cost: 35000000,
            annualRevenue: 5900000,
            annualCost: 1900000,
            reputation: 2,
            exclusivity: 3,
            positive: true,
            important: true
        },

        {
            id: "miami-office",
            category: "investment",
            title: "Project Atlantic",
            location: "Miami",
            description:
                "Ein eigener Executive-Standort könnte unsere Präsenz in Nordamerika erweitern.",
            cost: 62000000,
            annualRevenue: 11500000,
            annualCost: 4200000,
            reputation: 4,
            exclusivity: 2,
            positive: true,
            important: true
        },

        {
            id: "dubai-office",
            category: "investment",
            title: "Project Mirage",
            location: "Dubai",
            description:
                "Ein internationaler Partner bietet einen exklusiven Standort für unsere Privatfluggesellschaft an.",
            cost: 85000000,
            annualRevenue: 16000000,
            annualCost: 6500000,
            reputation: 4,
            exclusivity: 3,
            positive: true,
            important: true
        },

        {
            id: "private-islands",
            category: "partnership",
            title: "The Island Collection",
            location: "Malediven",
            description:
                "Eine private Inselgruppe bietet unseren ECLIPSE-, OBSIDIAN- und AETHER-Mitgliedern exklusiven Zugang.",
            cost: 6500000,
            annualRevenue: 4800000,
            annualCost: 1600000,
            reputation: 2,
            exclusivity: 4,
            positive: true,
            important: true
        },

        {
            id: "maritime",
            category: "partnership",
            title: "The Maritime Alliance",
            location: "Monaco",
            description:
                "Ein Superyacht-Unternehmen möchte eine langfristige Partnerschaft mit ALTITUDE SOCIETY eingehen.",
            cost: 8500000,
            annualRevenue: 6200000,
            annualCost: 2200000,
            reputation: 3,
            exclusivity: 3,
            positive: true,
            important: true
        },

        {
            id: "luxury-hospitality",
            category: "partnership",
            title: "The Signature Collection",
            location: "International",
            description:
                "Eine ausgewählte Gruppe luxuriöser Hotels bietet eine vertrauliche Zusammenarbeit an.",
            cost: 4200000,
            annualRevenue: 3400000,
            annualCost: 1100000,
            reputation: 2,
            exclusivity: 2,
            positive: true,
            important: false
        },

        {
            id: "private-event",
            category: "event",
            title: "The Sovereign Gathering",
            location: "Vertraulich",
            description:
                "Eine exklusive Veranstaltung könnte die Bindung unserer wichtigsten Mitglieder stärken.",
            cost: 1800000,
            reputation: 3,
            exclusivity: 4,
            satisfaction: 4,
            positive: true,
            important: false
        },

        {
            id: "client-complaint",
            category: "crisis",
            title: "Confidential Client Affairs",
            description:
                "Ein hochrangiges Mitglied ist mit dem bisherigen Concierge-Service unzufrieden.",
            cost: 125000,
            reputation: 1,
            satisfaction: 3,
            declineReputation: -3,
            declineSatisfaction: -5,
            positive: false,
            important: true
        },

        {
            id: "negative-press",
            category: "crisis",
            title: "Reputation Advisory",
            description:
                "Ein kritischer Medienbericht erfordert eine professionelle Reaktion unserer Geschäftsleitung.",
            cost: 450000,
            reputation: 2,
            declineReputation: -5,
            declineSatisfaction: -2,
            positive: false,
            important: true
        },

        {
            id: "technical-inspection",
            category: "crisis",
            title: "Technical Advisory",
            description:
                "Eine zusätzliche technische Inspektion eines Flugzeugs wird empfohlen. Die Flugsicherheit bleibt jederzeit gewährleistet.",
            cost: 750000,
            reputation: 1,
            declineReputation: -2,
            positive: false,
            important: true
        }

    ];

    /* SCHEDULER */

    function scheduleNext(from = now()) {

        const state = read();

        state.nextEventAt =
            from + random(5, 14) * DAY;

        save(state);

        return state.nextEventAt;

    }

    function initialize() {

        const state = read();

        if (!Number.isFinite(state.nextEventAt)) {

            scheduleNext();

        }

        return getOverview();

    }

    /* EXECUTIVE DECISIONS */

    function generateEvent(options = {}) {

        const offline = Boolean(options.offline);

        const state = read();

        const decisions = db().getDecisions();

        const owned = new Set([

            ...state.investments.map(item =>
                item.templateId
            ),

            ...state.partnerships.map(item =>
                item.templateId
            )

        ]);

        const available = EVENTS.filter(event => {

            if (offline && !event.positive) {
                return false;
            }

            if (owned.has(event.id)) {
                return false;
            }

            return !decisions.some(decision =>

                decision.templateId === event.id &&

                decision.status === "pending"

            );

        });

        if (!available.length) {
            return null;
        }

        const event = choose(available);

        const decision = db().addDecision({

            templateId: event.id,

            category: event.category,

            title: event.title,

            description: event.description,

            location: event.location || "Vertraulich",

            cost: event.cost,

            annualRevenue: event.annualRevenue || 0,

            annualCost: event.annualCost || 0,

            reputation: event.reputation || 0,

            exclusivity: event.exclusivity || 0,

            satisfaction: event.satisfaction || 0,

            declineReputation:
                event.declineReputation || 0,

            declineSatisfaction:
                event.declineSatisfaction || 0,

            positive: event.positive,

            important: event.important,

            generatedOffline: offline,

            expiresAt: null,

            classified: true

        });

        const updated = read();

        updated.generatedCount++;

        save(updated);

        if (
            decision.important &&
            !offline &&
            !clock().getPendingDecision()
        ) {

            clock().requireDecision(
                decision.reference
            );

        }

        document.dispatchEvent(
            new CustomEvent(
                "altitude:executivedecision",
                { detail: decision }
            )
        );

        return decision;

    }

    /* COMPANY REPUTATION */

    function applyEffects(effects) {

        const company = db().getCompany();

        return db().updateCompany({

            reputation: clamp(
                Number(company.reputation || 0) +
                Number(effects.reputation || 0)
            ),

            satisfaction: clamp(
                Number(company.satisfaction || 0) +
                Number(effects.satisfaction || 0)
            ),

            exclusivity: clamp(
                Number(company.exclusivity || 0) +
                Number(effects.exclusivity || 0)
            )

        });

    }

    /* INVESTMENT MANAGEMENT */

    function registerInvestment(decision, cost) {

        const state = read();

        const collection =
            decision.category === "investment"
                ? "investments"
                : "partnerships";

        const existing = state[collection].find(
            item =>
                item.reference === decision.reference
        );

        if (existing) {
            return existing;
        }

        const investment = {

            reference: decision.reference,

            templateId: decision.templateId,

            name: decision.title,

            location: decision.location,

            category: decision.category,

            acquisitionCost: cost,

            annualRevenue: decision.annualRevenue,

            annualCost: decision.annualCost,

            acquiredAt: iso(),

            nextPaymentAt: iso(now() + 30 * DAY),

            totalRevenue: 0,

            totalExpenses: 0,

            status: "active",

            simulated: true

        };

        state[collection].push(investment);

        save(state);

        return investment;

    }

    /* APPROVAL */

    function approve(reference) {

        requireDirector();

        const decision = db().getDecisions()
            .find(item =>
                item.reference === reference
            );

        if (!decision) {
            throw new Error("DECISION_NOT_FOUND");
        }

        if (decision.status !== "pending") {
            throw new Error("DECISION_ALREADY_PROCESSED");
        }

        const cost = Number(decision.cost);

        if (!Number.isFinite(cost) || cost < 0) {
            throw new Error("INVALID_COST");
        }

        const paymentReference =
            reference + "-APPROVAL";

        const alreadyPaid = db().getTransactions()
            .some(item =>
                item.reference === paymentReference
            );

        if (!alreadyPaid && cost > 0) {

            if (db().getCompany().balance < cost) {

                throw new Error(
                    "INSUFFICIENT_FUNDS"
                );

            }

            db().addTransaction(

                "expense",

                cost,

                decision.title,

                paymentReference,

                decision.category

            );

        }

        if (
            ["investment", "partnership"]
                .includes(decision.category)
        ) {

            registerInvestment(decision, cost);

        }

        applyEffects({

            reputation: decision.reputation,

            exclusivity: decision.exclusivity,

            satisfaction: decision.satisfaction

        });

        const result = db().updateDecision(reference, {

            status: "approved",

            decidedAt: iso(),

            decidedBy: "AS.FOUNDER",

            approvedCost: cost

        });

        clock().resolveDecision(reference);

        db().addActivity(

            "executive",

            decision.title + " genehmigt",

            reference

        );

        return result;

    }

    /* NEGOTIATIONS */

    function negotiate(reference, offer) {

        requireDirector();

        const decision = db().getDecisions()
            .find(item =>
                item.reference === reference
            );

        if (
            !decision ||
            decision.status !== "pending" ||
            !["investment", "partnership"]
                .includes(decision.category)
        ) {

            throw new Error(
                "NEGOTIATION_NOT_AVAILABLE"
            );

        }

        if (decision.negotiated) {

            throw new Error(
                "NEGOTIATION_ALREADY_USED"
            );

        }

        offer = Number(offer);

        if (
            !Number.isFinite(offer) ||
            offer < decision.cost * 0.6 ||
            offer >= decision.cost
        ) {

            throw new Error("INVALID_OFFER");

        }

        const ratio = offer / decision.cost;

        const probability =
            Math.min(0.95, (ratio - 0.5) * 2);

        const accepted =
            Math.random() < probability;

        const result = db().updateDecision(reference, {

            negotiated: true,

            originalCost: decision.cost,

            counterOffer: offer,

            negotiationAccepted: accepted,

            cost: accepted
                ? offer
                : decision.cost

        });

        return {

            accepted,

            decision: result

        };

    }

    /* REJECT OR DEFER */

    function reject(reference) {

        requireDirector();

        const decision = db().getDecisions()
            .find(item =>
                item.reference === reference
            );

        if (
            !decision ||
            decision.status !== "pending"
        ) {

            throw new Error(
                "INVALID_DECISION_STATUS"
            );

        }

        if (!decision.positive) {

            applyEffects({

                reputation:
                    decision.declineReputation,

                satisfaction:
                    decision.declineSatisfaction

            });

        }

        const result = db().updateDecision(reference, {

            status: "rejected",

            decidedAt: iso(),

            decidedBy: "AS.FOUNDER"

        });

        clock().resolveDecision(reference);

        db().addActivity(

            "executive",

            decision.title + " abgelehnt",

            reference

        );

        return result;

    }

    function defer(reference) {

        requireDirector();

        const decision = db().getDecisions()
            .find(item =>
                item.reference === reference
            );

        if (
            !decision ||
            decision.status !== "pending"
        ) {

            throw new Error(
                "INVALID_DECISION_STATUS"
            );

        }

        const result = db().updateDecision(reference, {

            deferredAt: iso(),

            deferred: true

        });

        clock().resolveDecision(reference);

        return result;

    }

    /* INVESTMENT INCOME */

    function processInvestments(
        timestamp = now(),
        offline = false
    ) {

        const state = read();

        let income = 0;
        let expenses = 0;
        let payments = 0;
        let changed = false;

        const assets = [

            ...state.investments,

            ...state.partnerships

        ];

        for (const asset of assets) {

            if (asset.status !== "active") {
                continue;
            }

            let due = Date.parse(asset.nextPaymentAt);

            let safety = 0;

            while (
                Number.isFinite(due) &&
                due <= timestamp &&
                safety < 1200
            ) {

                const reference =
                    asset.reference +
                    "-" +
                    iso(due).slice(0, 10);

                const transactions =
                    db().getTransactions();

                const revenue = Math.round(

                    asset.annualRevenue * 30 / 365

                );

                const cost = Math.round(

                    asset.annualCost * 30 / 365

                );

                const revenueExists =
                    transactions.some(item =>

                        item.reference ===
                            reference + "-INCOME"

                    );

                const costExists =
                    transactions.some(item =>

                        item.reference ===
                            reference + "-COST"

                    );

                if (
                    offline &&
                    revenue < cost
                ) {

                    due += 30 * DAY;

                    asset.nextPaymentAt = iso(due);

                    changed = true;

                    safety++;

                    continue;

                }

                if (!revenueExists && revenue > 0) {

                    db().addTransaction(

                        "income",

                        revenue,

                        asset.name + " · Ertrag",

                        reference + "-INCOME",

                        "investment-income",

                        due

                    );

                    asset.totalRevenue += revenue;

                    income += revenue;

                }

                if (!costExists && cost > 0) {

                    db().addTransaction(

                        "expense",

                        cost,

                        asset.name + " · Betrieb",

                        reference + "-COST",

                        "investment-cost",

                        due

                    );

                    asset.totalExpenses += cost;

                    expenses += cost;

                }

                payments++;

                due += 30 * DAY;

                asset.nextPaymentAt = iso(due);

                changed = true;

                safety++;

            }

        }

        if (changed) {
            save(state);
        }

        return {

            income,

            expenses,

            payments,

            net: income - expenses

        };

    }

    /* TIME PROCESSING */

    function processUntil(
        timestamp = now(),
        offline = false
    ) {

        const finances = processInvestments(
            timestamp,
            offline
        );

        const state = read();

        let decision = null;

        if (
            state.enabled &&
            Number.isFinite(state.nextEventAt) &&
            state.nextEventAt <= timestamp
        ) {

            const pending =
                db().getPendingDecisions().length;

            if (pending < 8) {

                decision = generateEvent({

                    offline

                });

            }

            scheduleNext(timestamp);

        }

        return {

            ...finances,

            decision,

            offline

        };

    }

    /* EXECUTIVE OVERVIEW */

    function getOverview() {

        const state = read();

        const investments = state.investments;

        const partnerships = state.partnerships;

        const assets = [

            ...investments,

            ...partnerships

        ];

        return {

            enabled: state.enabled,

            nextEventAt: state.nextEventAt,

            pendingDecisions:
                db().getPendingDecisions().length,

            generatedCount: state.generatedCount,

            investments,

            partnerships,

            investedCapital: assets.reduce(

                (total, asset) =>
                    total + asset.acquisitionCost,

                0

            ),

            annualRevenue: assets.reduce(

                (total, asset) =>
                    total + asset.annualRevenue,

                0

            ),

            annualCosts: assets.reduce(

                (total, asset) =>
                    total + asset.annualCost,

                0

            ),

            offlineProtection: true

        };

    }

    window.AltitudeExecutive = {

        initialize,

        scheduleNext,

        generateEvent,

        approve,

        negotiate,

        reject,

        defer,

        processInvestments,

        processUntil,

        getOverview

    };

})();
